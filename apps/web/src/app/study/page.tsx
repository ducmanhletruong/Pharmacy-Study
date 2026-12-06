import { readAuthConfig } from '../../config'
import { redirect } from 'next/navigation'
import { currentActor } from '../../server/auth/actor'
import { LearningWorkbench } from '../../components/learning-workbench'
export default async function StudyPage() {
  const actor = await currentActor()
  if (!actor) redirect('/login?next=/study')
  return (
    <LearningWorkbench
      member={{ name: actor.name, role: actor.role }}
      canSignOut={readAuthConfig().AUTH_MODE !== 'dev'}
    />
  )
}
