---
'react-native-nitro-ui': patch
---

iOS: a `Menu`, `Picker`, `DatePicker` or `ButtonGroup` in a react-native-screens or expo-router
`headerLeft` or `headerRight` mounts, draws and opens there. It used to crash the app with an
Objective-C exception as soon as it entered the navigation bar.
