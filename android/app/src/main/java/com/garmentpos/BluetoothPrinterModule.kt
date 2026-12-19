package com.garmentpos

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableMap
import java.io.IOException
import java.util.UUID
import java.util.concurrent.Executors

/**
 * Sends raw bytes to classic Bluetooth (SPP) printers. JavaScript builds the
 * bytes and asks for the runtime permissions; this only finds, pairs and talks.
 */
@SuppressLint("MissingPermission")
class BluetoothPrinterModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {

  // One thread, so two jobs can never mix on the same printer
  private val executor = Executors.newSingleThreadExecutor()
  private val mainHandler = Handler(Looper.getMainLooper())
  private var scanReceiver: BroadcastReceiver? = null

  private val adapter: BluetoothAdapter?
    get() = (context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter

  override fun getName(): String = "BluetoothPrinter"

  @ReactMethod
  fun getState(promise: Promise) = guarded(promise) {
    val current = adapter
    promise.resolve(
      when {
        current == null -> "unsupported"
        current.isEnabled -> "on"
        else -> "off"
      },
    )
  }

  /** Shows the system "turn on Bluetooth" prompt. */
  @ReactMethod
  fun requestEnable(promise: Promise) = guarded(promise) {
    val intent = Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE)
    val activity = context.currentActivity
    if (activity != null) {
      activity.startActivity(intent)
    } else {
      context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    promise.resolve(null)
  }

  @ReactMethod
  fun getPairedDevices(promise: Promise) = guarded(promise) {
    val list = Arguments.createArray()
    requireAdapter().bondedDevices.orEmpty().forEach { list.pushMap(describe(it)) }
    promise.resolve(list)
  }

  @ReactMethod
  fun startScan(promise: Promise) = guarded(promise) {
    val current = requireAdapter()
    stopScanning()
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(receiverContext: Context, intent: Intent) {
        when (intent.action) {
          BluetoothDevice.ACTION_FOUND ->
            deviceFrom(intent)?.let { context.emitDeviceEvent(EVENT_FOUND, describe(it)) }
          BluetoothAdapter.ACTION_DISCOVERY_FINISHED -> {
            stopScanning()
            context.emitDeviceEvent(EVENT_SCAN_FINISHED, null)
          }
        }
      }
    }
    register(
      receiver,
      IntentFilter(BluetoothDevice.ACTION_FOUND).apply {
        addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED)
      },
    )
    scanReceiver = receiver
    if (!current.startDiscovery()) {
      stopScanning()
      throw PrinterException("SCAN_FAILED", "Bluetooth search could not start.")
    }
    promise.resolve(null)
  }

  @ReactMethod
  fun stopScan(promise: Promise) = guarded(promise) {
    stopScanning()
    promise.resolve(null)
  }

  /** Pairs with a device. Android shows its own PIN prompt when one is needed. */
  @ReactMethod
  fun pair(address: String, promise: Promise) = guarded(promise) {
    val device = requireDevice(address)
    if (device.bondState == BluetoothDevice.BOND_BONDED) {
      promise.resolve(null)
      return@guarded
    }
    stopScanning()

    var finished = false
    lateinit var receiver: BroadcastReceiver
    // Runs on the main thread only, like the receiver and the timeout
    fun finish(paired: Boolean) {
      if (finished) return
      finished = true
      unregister(receiver)
      if (paired) {
        promise.resolve(null)
      } else {
        promise.reject("PAIR_FAILED", "Pairing was not completed.")
      }
    }
    receiver = object : BroadcastReceiver() {
      override fun onReceive(receiverContext: Context, intent: Intent) {
        if (deviceFrom(intent)?.address != address) return
        when (intent.getIntExtra(BluetoothDevice.EXTRA_BOND_STATE, BluetoothDevice.ERROR)) {
          BluetoothDevice.BOND_BONDED -> finish(true)
          BluetoothDevice.BOND_NONE -> finish(false)
        }
      }
    }
    register(receiver, IntentFilter(BluetoothDevice.ACTION_BOND_STATE_CHANGED))
    if (!device.createBond()) {
      mainHandler.post { finish(false) }
    }
    mainHandler.postDelayed({ finish(false) }, PAIR_TIMEOUT_MS)
  }

  /** Connects, writes every byte, then disconnects so other phones can print. */
  @ReactMethod
  fun print(address: String, data: ReadableArray, promise: Promise) {
    val bytes = toBytes(data)
    inBackground(promise) {
      connect(address).use { socket ->
        val output = socket.outputStream
        var offset = 0
        while (offset < bytes.size) {
          val length = minOf(CHUNK_SIZE, bytes.size - offset)
          output.write(bytes, offset, length)
          output.flush()
          offset += length
        }
        // Closing at once makes many printers drop the end of the job
        Thread.sleep(minOf(500L + bytes.size / 20, 4000L))
      }
      promise.resolve(null)
    }
  }

  /** Sends each command and returns its reply; an empty reply means no answer. */
  @ReactMethod
  fun query(address: String, commands: ReadableArray, timeoutMs: Double, promise: Promise) {
    val requests = (0 until commands.size()).mapNotNull { index ->
      commands.getArray(index)?.let(::toBytes)
    }
    inBackground(promise) {
      val replies = Arguments.createArray()
      connect(address).use { socket ->
        for (request in requests) {
          val reply = Arguments.createArray()
          exchange(socket, request, timeoutMs.toLong()).forEach { reply.pushInt(it) }
          replies.pushArray(reply)
        }
      }
      promise.resolve(replies)
    }
  }

  private fun exchange(socket: BluetoothSocket, request: ByteArray, timeoutMs: Long): List<Int> {
    val input = socket.inputStream
    while (input.available() > 0) {
      input.read()
    }
    socket.outputStream.write(request)
    socket.outputStream.flush()

    val reply = mutableListOf<Int>()
    var deadline = SystemClock.elapsedRealtime() + timeoutMs
    while (SystemClock.elapsedRealtime() < deadline && reply.size < MAX_REPLY) {
      if (input.available() > 0) {
        reply.add(input.read())
        deadline = SystemClock.elapsedRealtime() + REPLY_IDLE_MS
      } else {
        Thread.sleep(15)
      }
    }
    return reply
  }

  private fun connect(address: String): BluetoothSocket {
    val device = requireDevice(address)
    // Searching slows connecting down and often makes it fail
    requireAdapter().cancelDiscovery()

    val startedAt = SystemClock.elapsedRealtime()
    val secure = device.createRfcommSocketToServiceRecord(SPP_UUID)
    try {
      secure.connect()
      return secure
    } catch (error: IOException) {
      closeQuietly(secure)
      // A slow failure means the printer is off; a quick one is often a cheap
      // printer that refuses the secure link
      if (SystemClock.elapsedRealtime() - startedAt > QUICK_FAILURE_MS) {
        throw connectFailed(error)
      }
    }

    val insecure = device.createInsecureRfcommSocketToServiceRecord(SPP_UUID)
    try {
      insecure.connect()
      return insecure
    } catch (error: IOException) {
      closeQuietly(insecure)
      throw connectFailed(error)
    }
  }

  private fun connectFailed(cause: IOException) =
    PrinterException("CONNECT_FAILED", "Could not connect to the printer.", cause)

  private fun closeQuietly(socket: BluetoothSocket) {
    try {
      socket.close()
    } catch (_: IOException) {
      // Already closed
    }
  }

  private fun requireAdapter(): BluetoothAdapter {
    val current = adapter
      ?: throw PrinterException("UNSUPPORTED", "This phone has no Bluetooth.")
    if (!current.isEnabled) {
      throw PrinterException("BLUETOOTH_OFF", "Bluetooth is off.")
    }
    return current
  }

  private fun requireDevice(address: String): BluetoothDevice {
    if (!BluetoothAdapter.checkBluetoothAddress(address)) {
      throw PrinterException("BAD_ADDRESS", "The printer address is not valid.")
    }
    return requireAdapter().getRemoteDevice(address)
  }

  private fun describe(device: BluetoothDevice): WritableMap = Arguments.createMap().apply {
    putString("address", device.address)
    putString("name", device.name)
    putBoolean("paired", device.bondState == BluetoothDevice.BOND_BONDED)
    putInt("deviceClass", device.bluetoothClass?.deviceClass ?: 0)
    putBoolean("lowEnergyOnly", device.type == BluetoothDevice.DEVICE_TYPE_LE)
  }

  private fun deviceFrom(intent: Intent): BluetoothDevice? =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
    } else {
      @Suppress("DEPRECATION")
      intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE)
    }

  private fun register(receiver: BroadcastReceiver, filter: IntentFilter) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      // Bluetooth runs under its own system user, so NOT_EXPORTED would miss
      // these events. Only the system is allowed to send them.
      context.registerReceiver(receiver, filter, Context.RECEIVER_EXPORTED)
    } else {
      @SuppressLint("UnspecifiedRegisterReceiverFlag")
      context.registerReceiver(receiver, filter)
    }
  }

  private fun unregister(receiver: BroadcastReceiver) {
    try {
      context.unregisterReceiver(receiver)
    } catch (_: IllegalArgumentException) {
      // Already unregistered
    }
  }

  @Synchronized
  private fun stopScanning() {
    scanReceiver?.let(::unregister)
    scanReceiver = null
    try {
      adapter?.cancelDiscovery()
    } catch (_: SecurityException) {
      // Without the permission no search can be running
    }
  }

  private fun toBytes(values: ReadableArray): ByteArray =
    ByteArray(values.size()) { index -> values.getInt(index).toByte() }

  private fun guarded(promise: Promise, block: () -> Unit) {
    try {
      block()
    } catch (error: PrinterException) {
      promise.reject(error.code, error.message, error)
    } catch (error: SecurityException) {
      promise.reject("NO_PERMISSION", "Bluetooth permission is missing.", error)
    } catch (error: IOException) {
      promise.reject("CONNECTION_LOST", "The connection to the printer was lost.", error)
    } catch (error: RuntimeException) {
      promise.reject("PRINTER_ERROR", error.message ?: "Printer error.", error)
    }
  }

  private fun inBackground(promise: Promise, block: () -> Unit) {
    executor.execute { guarded(promise, block) }
  }

  // NativeEventEmitter calls these; events here need no bookkeeping
  @ReactMethod fun addListener(eventName: String) = Unit

  @ReactMethod fun removeListeners(count: Double) = Unit

  override fun invalidate() {
    super.invalidate()
    stopScanning()
    executor.shutdown()
  }

  private class PrinterException(val code: String, message: String, cause: Throwable? = null) :
    Exception(message, cause)

  private companion object {
    val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
    const val EVENT_FOUND = "BluetoothPrinterFound"
    const val EVENT_SCAN_FINISHED = "BluetoothPrinterScanFinished"
    const val CHUNK_SIZE = 512
    const val MAX_REPLY = 256
    const val REPLY_IDLE_MS = 120L
    const val QUICK_FAILURE_MS = 4000L
    const val PAIR_TIMEOUT_MS = 45000L
  }
}
