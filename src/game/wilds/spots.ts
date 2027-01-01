/** what has a name on the map of a place: a stretch of land, something that stands there, or a house; where its middle is, and how far it
 *  reaches (metres) */
export interface MapSpot { name: string; of: 'land' | 'place' | 'house' | 'castle'; x: number; z: number; halfX: number; halfZ: number }
