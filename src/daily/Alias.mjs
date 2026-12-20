import { hashText } from './Daily.mjs'

// Every player gets a stable, friendly handle derived from their anonymous id.
// Handles are safe to show in public videos without moderation.
const ALIAS_ADJECTIVES = [
  'Swift', 'Bold', 'Frosty', 'Sunny', 'Brave', 'Nimble', 'Lucky', 'Breezy',
  'Snowy', 'Zippy', 'Daring', 'Plucky', 'Mellow', 'Sparky', 'Rapid', 'Chilly',
  'Gentle', 'Wild', 'Clever', 'Jolly', 'Quiet', 'Peppy', 'Steady', 'Merry',
  'Polar', 'Golden', 'Silver', 'Crimson', 'Azure', 'Misty', 'Alpine', 'Glacial',
  'Powder', 'Velvet', 'Comet', 'Thunder', 'Lunar', 'Solar', 'Cosmic', 'Turbo',
]
const ALIAS_ANIMALS = [
  'Marmot', 'Ibex', 'Chamois', 'Lynx', 'Ermine', 'Hare', 'Fox', 'Owl', 'Raven',
  'Eagle', 'Falcon', 'Pika', 'Yak', 'Moose', 'Elk', 'Badger', 'Otter', 'Wolf',
  'Bear', 'Puffin', 'Penguin', 'Seal', 'Walrus', 'Husky', 'Goat', 'Llama',
  'Alpaca', 'Bison', 'Caribou', 'Ptarmigan', 'Wren', 'Kestrel', 'Beaver',
  'Squirrel', 'Chipmunk', 'Stoat', 'Lemming', 'Snowcat', 'Yeti', 'Sasquatch',
]

export function playerAlias(playerId) {
  const h = hashText(String(playerId))
  return (
    ALIAS_ADJECTIVES[h % ALIAS_ADJECTIVES.length] +
    ' ' +
    ALIAS_ANIMALS[Math.floor(h / ALIAS_ADJECTIVES.length) % ALIAS_ANIMALS.length]
  )
}
