// A light buzz (not in Unity), e.g. when a team's time runs out. The native apps use Capacitor's
// Haptics plugin (iOS web views can't vibrate); the web build uses the Vibration API where the
// browser has one (Android), and nothing elsewhere.
import { Haptics, NotificationType } from '@capacitor/haptics'
import { isNative } from './platform'

export function buzz() {
  if (isNative) void Haptics.notification({ type: NotificationType.Warning }).catch(() => {})
  else navigator.vibrate?.([70, 60, 70])
}
