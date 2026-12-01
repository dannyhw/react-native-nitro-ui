---
'react-native-nitro-ui': patch
---

Android: controls on a react-native-screens native-stack screen are drawn again when you go back to
it. Pushing another screen used to leave every control on the covered screen blank, untappable and
missing from the accessibility tree until the screen was remounted.
