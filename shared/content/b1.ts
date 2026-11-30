import type { LevelSpec } from "../builder";
import p1 from "./b1-1";
import p2 from "./b1-2";
import p3 from "./b1-3";

const lv: LevelSpec = { level: "B1", units: [...p1, ...p2, ...p3] };
export default lv;
