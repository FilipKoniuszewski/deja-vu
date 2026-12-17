import { reportContext } from "../src/recall/reportContext";
import { fictionalProfile } from "./fictionalProfiles";

const examples = (["new", "established"] as const).map((profile) => [
  profile,
  reportContext(fictionalProfile(profile)).context,
]);
console.log(JSON.stringify(Object.fromEntries(examples), null, 2));
