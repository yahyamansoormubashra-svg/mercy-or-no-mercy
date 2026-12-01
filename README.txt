MERCY – online game website (version 6)
Created by Omar Daraghmeh & Yahya Mansoor Quraishi

This folder is the whole game. Put it online by dropping the whole folder (or the zip) on Netlify while you're logged in.
Keep index.html at the top of the folder.

New in version 6:
  - How to play: a practice game with Coach Hoot, who shows you every card step by step.
    (You can also still read the rules on one page.)
  - Rematch: after an online game, everyone taps Rematch and a new game starts in the same room.
    With friends, the host can also take everyone back to the room to change the robots.
    In Play the World you have 20 seconds to all tap Rematch, or you go back to look for a new match.
  - Sounds and music: made by the browser itself, so there are no sound files.
    The speaker button turns everything on or off. In a game, Menu has Music and Sounds switches.
    The music changes when the board flips to the No Mercy side.
  - Profile pictures: pick a character and a colour. If you're signed in, it follows you to every device.
  - Leaderboard: the best players with an account. You can hide yourself on your account page.
  - Animations: pieces hop space by space, portals swallow and spit out pieces, played cards fly to the middle,
    big MERCY! and NO MERCY! words, money flying to the winner, and Level up / Level down shows.
  - Level groups: Bronze (Level 1+), Silver (5+), Gold (10+), Ruby (15+) and Diamond (20+).
  To see an animation without playing, add one of these to the end of the website address:
    ?fx=levelup   ?fx=leveldown   ?fx=mercy   ?fx=nomercy   ?fx=coins

Play with friends:
  One player taps "Play with friends" > "Create a room" and sends the 5-letter code.
  Everyone else taps "Play with friends" and joins with that code.
  The host can add robots (any number, up to 10 players in all) and pick how good they are:
  Easy, Medium, Hard or Expert. If the room is full, a friend who joins takes a robot's seat.
  The host's device runs the game and plays for the robots, so the host keeps the page open.
  Players connect directly to each other using the free PeerJS service.
  If someone can't connect on a school or work Wi-Fi, try mobile data.

Play vs bots:
  Play on one device against 1 to 9 robots: Easy, Medium, Hard or Expert.

Play the World:
  Pick how many players you want (2 to 10, counting you). For the first 30 seconds it looks for
  people near your level, then for anyone who picked the same number. The game starts by itself
  when it's full. If it isn't full after 1 minute, it starts with whoever joined (at least 2).
  If nobody joins, it stops looking.
  The person who was waiting first runs the game, so if they leave, the match ends.
  If anyone else's connection drops, a bot plays for them until they come back.

Levels:
  Everyone starts at 1000 points = Level 1. Every 50 points is a level, up or down.
  Finish ahead of other players to gain points; finish behind them to lose some.
  Beating stronger players, or harder bots, is worth more.
  Leaving a game before it ends counts as finishing last.
  Games on one shared device, and the tutorial, don't count.

Accounts (to keep your level and picture on every device):
  Uses Netlify Identity, the free login service of the website host.
  It must be switched on once: Netlify > the project > Project configuration > Identity > Enable Identity.
  Levels are kept in each player's account profile. Someone very good with computers could edit
  their own level; stopping that would need extra server code.

Leaderboard:
  The file netlify/functions/leaderboard.js is a tiny program that runs on Netlify, not in the browser.
  It reads the levels from the accounts and sends back the top 50 names, levels and pictures (never emails).
  It needs Identity switched on (see Accounts). netlify.toml tells Netlify where that program is.
  To check it works, open: your-website/.netlify/functions/leaderboard
  If that says "Page not found", Netlify didn't set up the program from the drop. Then the rest of the
  game still works; only the leaderboard page says it isn't switched on yet.
