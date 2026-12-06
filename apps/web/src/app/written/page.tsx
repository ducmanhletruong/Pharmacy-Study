import { readAuthConfig } from '../../config'
import { redirect } from 'next/navigation'
import { currentActor } from '../../server/auth/actor'
import { WrittenWorkbench } from '../../components/written-workbench'
export default async function WrittenPage() {
  const actor = await currentActor()
  if (!actor) redirect('/login?next=/written')
  return (
    <WrittenWorkbench
      member={{ name: actor.name, role: actor.role }}
      canSignOut={readAuthConfig().AUTH_MODE !== 'dev'}
    />
  )
}
