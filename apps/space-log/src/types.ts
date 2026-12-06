export type ActivityType = {
  id: string;
  label: string;
  color: string;
};

export type Station = {
  id: string;
  roomId: string;
  name_zh: string;
  note_zh?: string;
  kind: string;
  poly: number[][];
};

export type Room = {
  id: string;
  name: string;
  name_zh: string;
  color: string;
  bounds: number[];
};

export type MapMeta = {
  mode?: string;
  image: string;
  width: number;
  height: number;
  rooms: Room[];
  stations: Station[];
};

export type Entry = {
  id: string;
  start: string;
  end: string;
  roomId: string;
  stationId: string;
  people: number;
  activity: string;
  note?: string;
  images?: string[];
  zoneId?: string;
  /** Classmates sharing this id render as the same color. */
  groupId?: string;
  /** Stable person key; residents use octo / vecto / saverio. */
  personId?: string;
};

export type LogData = {
  title: string;
  scope?: string;
  timezone?: string;
  activityTypes: ActivityType[];
  entries: Entry[];
  schemaVersion?: number;
};

export type AgentStop = {
  stationId: string;
  start: number;
  end: number;
  activity: string;
  entryId: string;
  note?: string;
};

export type Agent = {
  id: string;
  entryId: string;
  stationId: string;
  roomId: string;
  color: string;
  index: number;
  total: number;
  label: string;
  start: number;
  end: number;
  groupId?: string;
  personId?: string;
  activity: string;
  activityColor: string;
  /** Multi-stop itinerary for one person (Saverio / Octo). */
  stops?: AgentStop[];
};
