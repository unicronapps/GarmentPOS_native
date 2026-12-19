package com.garmentpos

import android.media.AudioAttributes
import android.media.SoundPool
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** Checkout sounds, made by scripts/generate-sounds.js. Uses the media volume. */
class ScanFeedbackModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val pool = SoundPool.Builder()
    .setMaxStreams(3)
    .setAudioAttributes(
      AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build(),
    )
    .build()

  private val loaded = mutableSetOf<Int>()
  /** Asked for before it finished loading, so it plays as soon as it has. */
  private var waiting: Int? = null

  private val successSound: Int
  private val errorSound: Int
  private val saleSound: Int

  init {
    pool.setOnLoadCompleteListener { _, sound, status ->
      if (status == 0) onLoaded(sound)
    }
    successSound = pool.load(reactContext, R.raw.scan_success, 1)
    errorSound = pool.load(reactContext, R.raw.scan_error, 1)
    saleSound = pool.load(reactContext, R.raw.sale_complete, 1)
  }

  override fun getName(): String = "ScanFeedback"

  @ReactMethod
  fun playBeep(isError: Boolean) = play(if (isError) errorSound else successSound)

  @ReactMethod
  fun playSaleComplete() = play(saleSound)

  @Synchronized
  private fun onLoaded(sound: Int) {
    loaded.add(sound)
    if (waiting == sound) {
      play(sound)
    }
  }

  @Synchronized
  private fun play(sound: Int) {
    if (sound in loaded) {
      waiting = null
      pool.play(sound, 1f, 1f, 1, 0, 1f)
    } else {
      waiting = sound
    }
  }

  override fun invalidate() {
    super.invalidate()
    pool.release()
  }
}
