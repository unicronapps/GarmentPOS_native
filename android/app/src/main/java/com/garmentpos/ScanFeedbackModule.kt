package com.garmentpos

import android.media.AudioManager
import android.media.ToneGenerator
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class ScanFeedbackModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private var toneGenerator: ToneGenerator? = null

  override fun getName(): String = "ScanFeedback"

  @Synchronized
  private fun getOrCreateToneGenerator(): ToneGenerator? {
    if (toneGenerator == null) {
      toneGenerator = try {
        ToneGenerator(AudioManager.STREAM_MUSIC, 90)
      } catch (_: RuntimeException) {
        null
      }
    }
    return toneGenerator
  }

  @ReactMethod
  fun playBeep(isError: Boolean) {
    try {
      val generator = getOrCreateToneGenerator() ?: return
      if (isError) {
        generator.startTone(ToneGenerator.TONE_PROP_NACK, 200)
      } else {
        generator.startTone(ToneGenerator.TONE_PROP_BEEP, 110)
      }
    } catch (_: RuntimeException) {
      // Ignore audio hardware failures on headless or muted devices
    }
  }

  override fun invalidate() {
    super.invalidate()
    try {
      toneGenerator?.release()
    } catch (_: RuntimeException) {
      // Ignore release errors
    } finally {
      toneGenerator = null
    }
  }
}
