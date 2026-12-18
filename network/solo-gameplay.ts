// Private composition only. Stage beside the game's encounter.ts (rules.ts)
// and generated grid; do not include in the hosted module.
import { stageGameplay } from '../../private-solo/gameplay-checkpoint';
import { equipmentFor, initialEntity, initialPlayerHealth, selectEquipment, validLoadout } from './rules';
import { spawn } from './grid';

export function stageSolo(...args: [
  Parameters<typeof stageGameplay>[0],
  Parameters<typeof stageGameplay>[1],
  Parameters<typeof stageGameplay>[2]
]) {
  return stageGameplay(...args, ({player,entity}) => {
    if (player.health > initialPlayerHealth || entity.health > initialEntity(spawn).health ||
        !entity.revision || (player.loadout !== 0 && !validLoadout(player.loadout))) return false;
    if (!player.manualEquipment)
      return player.equipment === equipmentFor(player.loadout,player,entity);
    return [4,5,6,7,8,9].some(choice=>selectEquipment(player.loadout,choice) === player.equipment);
  });
}
