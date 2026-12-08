/**
 * Keeps every screen visible in screenshots, screen recordings and screen sharing (Google Meet, etc.).
 *
 * The app never sets FLAG_SECURE. The blank screens come from Android 15+ "sensitive content protection":
 * while the screen is shared or recorded, the system hides a whole window if it contains a password-type
 * text field (secureTextEntry). This marks those fields as not sensitive, in the main window and in Modal
 * dialogs. The fields stay masked (dots); only the window-hiding is turned off.
 */
const { withMainActivity } = require('expo/config-plugins');

const MARKER = '// @spacz allow-screen-capture';

const HELPERS = `
${MARKER}
private val spaczWatchedWindows =
  java.util.Collections.newSetFromMap(java.util.WeakHashMap<android.view.View, Boolean>())

private fun spaczAllowScreenCapture(window: android.view.Window?) {
  val decor = window?.decorView ?: return
  if (!spaczWatchedWindows.add(decor)) return
  decor.viewTreeObserver.addOnGlobalLayoutListener { spaczMarkNotSensitive(decor) }
  spaczMarkNotSensitive(decor)
}

private fun spaczMarkNotSensitive(view: android.view.View) {
  if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.VANILLA_ICE_CREAM &&
    view is android.widget.EditText &&
    view.contentSensitivity != android.view.View.CONTENT_SENSITIVITY_NOT_SENSITIVE
  ) {
    view.contentSensitivity = android.view.View.CONTENT_SENSITIVITY_NOT_SENSITIVE
  }
  // A React Native <Modal> draws in its own dialog window.
  if (view is com.facebook.react.views.modal.ReactModalHostView) {
    spaczAllowScreenCapture(view.dialog?.window)
  }
  if (view is android.view.ViewGroup) {
    for (i in 0 until view.childCount) spaczMarkNotSensitive(view.getChildAt(i))
  }
}
`;

module.exports = function withAllowScreenCapture(config) {
  return withMainActivity(config, (mod) => {
    if (mod.modResults.language !== 'kt') {
      throw new Error('with-allow-screen-capture: expected a Kotlin MainActivity');
    }
    let src = mod.modResults.contents;
    if (src.includes(MARKER)) return mod;
    const onCreate = /super\.onCreate\([^)]*\)/;
    if (!onCreate.test(src)) {
      throw new Error('with-allow-screen-capture: MainActivity.onCreate not found');
    }
    src = src.replace(onCreate, (call) => `${call}\n    spaczAllowScreenCapture(window)`);
    src = `${src.trimEnd()}\n${HELPERS}`;
    mod.modResults.contents = src;
    return mod;
  });
};
