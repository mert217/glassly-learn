import type { LevelSpec } from "../builder";
import p1 from "./a1-1";
import p2 from "./a1-2";
import p3 from "./a1-3";

const lv: LevelSpec = { level: "A1", units: [...p1, ...p2, ...p3] };
export default lv;
