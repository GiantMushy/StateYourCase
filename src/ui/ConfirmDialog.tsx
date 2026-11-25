// A yes/no question in a popup (see Popup): "no" (or Android's Back) cancels.
import { Popup, PopupButtons, PopupText } from './Popup'

export function ConfirmDialog({ message, cancelLabel, confirmLabel, onCancel, onConfirm }: {
  message: string
  cancelLabel: string
  confirmLabel: string
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <Popup onCancel={onCancel}>
      <PopupText>{message}</PopupText>
      <PopupButtons
        buttons={[
          { label: cancelLabel, onClick: onCancel },
          { label: confirmLabel, onClick: onConfirm },
        ]}
      />
    </Popup>
  )
}
