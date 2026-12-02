---
'react-native-nitro-ui': patch
---

Android: controls on a react-native-screens native-stack screen are drawn again when you pop back to
it. The previous fix covered a screen whose new owner was already running; on a real pop the controls
re-attach before that, and stayed blank.
