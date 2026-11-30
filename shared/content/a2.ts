import type { LevelSpec } from "../builder";
import p1 from "./a2-1";
import p2 from "./a2-2";
import p3 from "./a2-3";

const lv: LevelSpec = { level: "A2", units: [...p1, ...p2, ...p3] };
export default lv;
