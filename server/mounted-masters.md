# Masters for riders and pilots: a design

Nothing reads this or `mounted-masters.json` yet. It needs Static Void #184 first, which waits for
John, and a small engine change after it. The engine refuses the units as they are: nobody can be
taken from a job that rides.

**What happens.** A rider goes to the master's place in the stable, a pilot to the one in the siege
works, and becomes the master there as in any other trade: the same person, better gear, and the
**same mount or machine**. It is neither paid for again nor left behind.

**How many.** The master has one of the places the job has now, and isn't one more. A stable then
has a rider and their master; a siege works has a pilot, who becomes its master. So raids stay as
big as they are, and a town pays for no more mounts. (One more of each would fit: three mounts and
two catapults got a place indoors in each of the four towns, on one world.)

**What the engine needs, on top of #184**

1. `steps.ts` `noSteps`: whoever rides may still go on to be the master of that very job.
2. `towns.ts`: a master rides what their job rides. It is filled in from the job as the game's data is
   read, so `built(unit)` is right everywhere. The data doesn't say it twice, and "one unit to a
   building's mounts" doesn't count the master.
3. `jobs.ts` `asked`: for a job that rides, its master counts toward its places.
4. `townsfolk.ts`
   * `readyFor`: a master waits for no mount, as they bring their own. Masters without one count
     among those who take the next that is made.
   * `stables`: looks for the job, not for its master. It makes as many as now.
   * `converted`: passes masters over, or a saved town would hand out a mount for nothing.
   * `mountUp` and `park` stay as they are: a mount belongs to the person, not to the job.
5. `steps.ts` `spares`: the last who has a job may become its master. Today they never do, and a siege
   works has one pilot. **The escorts need this too:** they have one place in a town, so by the rule in
   #184 the escorts' master, whose data is in `world.json`, can't come to be. That is read from the
   code; no test has shown it.

**What to test, in the engine**

* One rider of two becomes the master and keeps the same mount: the same key, no metal, wood or gold
  spent on it, and no third one made.
* The only pilot becomes the master. After they die, one new pilot and one machine come, both paid for.
* Two who could go: one goes. A raid while they are on the way, and a mount lost on the way.
* A saved town with riders and pilots: everybody and every mount is still there, and none is new.

**The data.** `mounted-masters.json` has the eight units, by town, to go into `towns[].units`. The riders'
master has a katana and plate for a mace and a coat; the pilots' has a battle axe and plate. All of it
is gear the game has. `station` `master` is in both buildings already. Their looks aren't made: they
need `tools/characters/build.py` run again, as for the other masters.
