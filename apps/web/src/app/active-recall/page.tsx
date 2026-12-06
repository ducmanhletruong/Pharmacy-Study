import { redirect } from 'next/navigation'
import { currentActor } from '../../server/auth/actor'
import { readAuthConfig } from '../../config'
import { SiteHeader } from '../../components/site-header'
import { RecallDashboard } from '../../components/active-recall/dashboard'

export default async function ActiveRecallPage() {
  const actor = await currentActor()
  if (!actor) redirect('/login?next=/active-recall')
  return (
    <>
      <SiteHeader
        member={{ name: actor.name, role: actor.role }}
        canSignOut={readAuthConfig().AUTH_MODE !== 'dev'}
      />
      <RecallDashboard />
    </>
  )
}
