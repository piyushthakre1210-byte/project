# Add project specific ProGuard rules here.
-keepattributes JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class in.arogyarescue.emergency.** { *; }
-dontwarn okhttp3.**
-dontwarn okio.**
