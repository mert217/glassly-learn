import type { LevelSpec } from "../builder";
import p1 from "./b2-1";
import p2 from "./b2-2";
import p3 from "./b2-3";

const lv: LevelSpec = { level: "B2", units: [...p1, ...p2, ...p3] };
export default lv;
