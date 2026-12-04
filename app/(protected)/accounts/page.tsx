import { listAccounts } from '@/lib/finance/accounts'
import { AccountsView } from './accounts-view'

export default async function Page() {
  const accounts = await listAccounts({ includeArchived: true })
  return <AccountsView accounts={accounts} />
}
