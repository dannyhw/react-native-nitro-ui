---
'react-native-nitro-ui': patch
---

`IconButton`: on Android a `standard` (the default) or `outlined` icon button now draws its glyph,
and an outlined one its ring, in Material's icon-button colour for the current scheme
(`onSurfaceVariant`). It drew them black in both modes, so they could not be seen in dark mode.
`filled`, `tonal` and a `tintColor` are unchanged.
