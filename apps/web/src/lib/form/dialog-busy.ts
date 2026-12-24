import { createContext, useContext } from 'react'
/**
 * Lets a form inside `FormDialog` tell the dialog a submit is in flight, so Escape and
 * backdrop clicks cannot close it mid-request. `FormRoot` reports for you.
 */
export const DialogBusyContext = createContext<(busy: boolean) => void>(() => {})
export const useDialogBusy = () => useContext(DialogBusyContext)
