import { SITE } from './incidents.ts'
import { discordMessage } from './send.ts'

const address = process.env.DISCORD_WEBHOOK
if (!address) throw new Error('No Discord address yet: add the DISCORD_WEBHOOK secret first')
const response = await fetch(`${address}?wait=true`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(discordMessage('Test: Action Watchdog can reach this channel', 'Nothing moved. Real messages look like this:\nv1.2.3  0123456789ab -> ba9876543210', SITE, false)),
}).catch(() => { throw new Error('Discord did not answer') })
if (!response.ok) throw new Error(`Discord answered ${response.status}`)
console.log('Sent. Check the channel.')
