import { LandingPage } from '../components/landing-page'
import { Practice } from '../components/practice'
import { currentActor } from '../server/auth/actor'
import { readAuthConfig } from '../config'

export default async function HomePage() {
  const actor = await currentActor()
  if (!actor) return <LandingPage />
  return (
    <Practice
      member={{ name: actor.name, role: actor.role }}
      canSignOut={readAuthConfig().AUTH_MODE !== 'dev'}
    />
  )
}
