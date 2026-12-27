import { redirect } from 'next/navigation'

// Keep bookmarks on the same saved-estimate view as the Matchday link.
export default function UpcomingRedirect() {
  redirect('/lab')
}
