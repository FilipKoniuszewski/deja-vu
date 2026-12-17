import { trialRequest } from "./reportTrial";

for (const profile of ["new", "established"] as const) {
  console.log(JSON.stringify({ profile, request: trialRequest(profile) }));
}
