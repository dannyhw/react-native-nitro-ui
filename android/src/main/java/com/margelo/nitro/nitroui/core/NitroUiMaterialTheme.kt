package com.margelo.nitro.nitroui.core

import androidx.compose.material3.MotionScheme
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.graphics.Color
import java.util.concurrent.atomic.AtomicInteger

/**
 * The process-wide choice between Material 3 Expressive (the default) and baseline Material 3.
 * Snapshot state, so a change recomposes every theme root already on screen; it may be
 * written from any thread.
 */
object NitroUiMaterialTheme {
  private val expressiveState = mutableStateOf(true)

  /** `true` for Material 3 Expressive (the default), `false` for the baseline theme. */
  var expressive: Boolean
    get() = expressiveState.value
    set(value) {
      if (expressiveState.value != value) {
        expressiveState.value = value
      }
    }

  /** Process totals of theme roots composed, by the motion scheme their content saw. */
  private val expressiveRoots = AtomicInteger(0)
  private val baselineRoots = AtomicInteger(0)
  private val otherRoots = AtomicInteger(0)

  // The scheme of the theme root that composed last. Read by tests, which cannot ask the
  // device's palette themselves; written on the UI thread and read from another.
  @Volatile private var dark = false

  @Volatile private var onSurfaceVariant: Color? = null

  @Volatile private var primary: Color? = null

  /** Content subtrees created under a theme root; switching the theme must not add to it. */
  private val contentCreated = AtomicInteger(0)

  internal fun noteContentCreated(): Int = contentCreated.incrementAndGet()

  internal fun noteComposed(
    motionScheme: MotionScheme,
    dark: Boolean,
    onSurfaceVariant: Color,
    primary: Color,
  ) {
    when {
      motionScheme === MotionScheme.expressive() -> expressiveRoots.incrementAndGet()
      motionScheme === MotionScheme.standard() -> baselineRoots.incrementAndGet()
      else -> otherRoots.incrementAndGet()
    }
    this.dark = dark
    this.onSurfaceVariant = onSurfaceVariant
    this.primary = primary
  }

  fun report(): String =
    "setting=${if (expressive) "expressive" else "baseline"}" +
      ";expressive=${expressiveRoots.get()}" +
      ";baseline=${baselineRoots.get()}" +
      ";other=${otherRoots.get()}" +
      ";created=${contentCreated.get()}" +
      ";dark=$dark" +
      ";onSurfaceVariant=" +
      (onSurfaceVariant?.toRgbHex() ?: "none") +
      ";primary=" +
      (primary?.toRgbHex() ?: "none")
}
