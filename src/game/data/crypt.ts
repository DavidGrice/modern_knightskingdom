// The quest that opens the Sealed Crypt and the arena, by the name that the player knows it by.
import { DUNGEON_UNLOCK_QUEST } from '../dungeon';
import { QUESTS } from './quests';

export const CRYPT_QUEST = QUESTS.find(({ id }) => id === DUNGEON_UNLOCK_QUEST)!.name;
