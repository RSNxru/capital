import { BackupCodes } from './backup-codes'
import { SecurityCenter } from './security-center'

export default function MfaPage() {
  return <SecurityCenter backupCodes={<BackupCodes />} />
}
