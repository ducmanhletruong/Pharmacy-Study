import { LandingPage } from '../../components/landing-page'
import { currentActor } from '../../server/auth/actor'

export default async function IntroLandingRoute() {
  const actor = await currentActor()
  return <LandingPage signedIn={Boolean(actor)} />
}
