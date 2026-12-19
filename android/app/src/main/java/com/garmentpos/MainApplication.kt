package com.garmentpos

import android.app.Application
import android.content.Context
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.common.assets.ReactFontManager
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // Packages that cannot be autolinked yet can be added manually here, for example:
          // add(MyReactNativePackage())
          add(GarmentPosPackage())
        },
    )
  }

  override fun attachBaseContext(base: Context) {
    super.attachBaseContext(base.withCappedFontScale())
  }

  override fun onCreate() {
    super.onCreate()
    // Registered as a family so every fontWeight maps to its real font file
    ReactFontManager.getInstance().addCustomFont(this, "Plus Jakarta Sans", R.font.plus_jakarta_sans)
    loadReactNative(this)
  }
}
