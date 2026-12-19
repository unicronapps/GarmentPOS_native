package com.garmentpos

import android.content.Context
import android.content.res.Configuration

/** Phones allow up to 200%, which breaks the dense billing screens. */
private const val MAX_FONT_SCALE = 1.1f

/** Follows the phone's text size, but only up to [MAX_FONT_SCALE]. */
fun Context.withCappedFontScale(): Context {
  val current = resources.configuration.fontScale
  if (current <= MAX_FONT_SCALE) return this
  // Only this one value is overridden, so rotation and the rest still update
  return createConfigurationContext(Configuration().apply { fontScale = MAX_FONT_SCALE })
}
