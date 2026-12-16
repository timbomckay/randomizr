# Randomizr

Randomizr decides who opens the next gift at a family Christmas gathering. It runs on a TV or laptop that everyone can see, so the turn order is random and the kids stay involved the whole way through, rather than going youngest to oldest.

## People and gifts

**Person**:
Someone who can take part in the draw. Has a name and an optional birthday, and eventually relationships and notes.
_Avoid_: Entry, profile, item, participant

**Gift count**:
How many gifts a person has waiting to be opened. Each draw lowers it by one.
_Avoid_: Count, quantity, gifts remaining

**Default count**:
The gift count given to everyone at once, to start a new round or undo a test run, and to anyone added after. Remembered between visits; a person's own count is not.
_Avoid_: Starting count, original count, reset count

**Group**:
A set of people who draw together, before or after another group. With kids first, the kids open all their gifts, then the adults; with everyone together there is one group.
_Avoid_: Tier, bracket, age group

**Kid**:
A person at or under the kids' age on the day of the draw, worked out from their birthday. Everyone else, including anyone with no birthday, is an adult.
_Avoid_: Child, minor, little one; grown-up for adult

**Kids' age**:
The oldest age that still counts as a kid, 12 unless changed. Remembered between visits. At 0 there are no kids, and everyone draws together.
_Avoid_: Age limit, cutoff, threshold

**Kids first**:
The kids' group draws all its gifts before the adults. It is on whenever the kids' age is above 0.
_Avoid_: Kids mode, age order

## The draw

**Draw**:
One reveal of the person who opens the next gift.
_Avoid_: Pick, turn, spin, roll

**Draw order**:
The full sequence of draws for a round, worked out at the start so each person's gifts are spread through it.
_Avoid_: Stack, queue, shuffle

**Bowl**:
One round of the draw order. Everyone with a gift is in the first bowl; a person with more gifts than there are bowls has several entries in each, spaced apart.
_Avoid_: Bucket, round, batch

**Draw history**:
Every draw this year, in order, with when it happened and whether it was skipped. Kept until cleared, so it can be checked later.
_Avoid_: Log, past picks

**Stats**:
Fun facts about the year's draws (most gifts, quickest opener, most patient, and so on), shown one at a time under the ending, compared with last year where the change is big.
_Avoid_: Report, awards, analytics

**Skip**:
Passing over the person just drawn because they aren't there. Their gift goes back, they come up again later in their own group, and the next person is drawn.
_Avoid_: Undo, pass, come back

**Reveal**:
The animation that shows each drawn name.
_Avoid_: Transition, effect

## Screens and devices

**Entries screen**:
The setup screen listing everyone and their gift counts, adjusted each round before presenting.
_Avoid_: List view, setup view

**Menu**:
The ⋮ in the top-right corner, on every screen. On the entries screen: reset gifts (give everyone the default count), people (add, remove, birthdays), kids first (set the kids' age), draw history, full screen. While presenting: skip the person just drawn, draw history, full screen and back to the list.
_Avoid_: Settings panel, drawer

**Presenting**:
The full-screen mode where draws happen in front of everyone.
_Avoid_: Show mode, slideshow, playing

**Display**:
The device showing the presenting screen to the room, usually a TV or a laptop connected to one.
_Avoid_: Host, screen, TV app

**Remote**:
A phone paired with the display by its room code. It draws, skips, starts and stops presenting, and changes gift counts mid-game. Any number can be paired at once.
_Avoid_: Controller, clicker

**Room code**:
The four letters a display shows for pairing remotes, also inside its QR code. It stays the same until a new one is made, so paired phones reconnect on their own.
_Avoid_: PIN, pairing code, session ID

## Events (planned)

**Event**:
One gathering where gifts are opened, such as Christmas 2026.
_Avoid_: Gathering, party, session, round

**Attendee**:
A person taking part in a particular event, with that event's gift count, RSVP and opt-outs.
_Avoid_: Guest, member

**Gift pledge**:
An attendee's statement of which gifts they are bringing and for whom. It can be shared with others for a group gift.
_Avoid_: Gift list, contribution
