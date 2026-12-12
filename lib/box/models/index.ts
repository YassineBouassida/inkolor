import type { BoxModel } from "../types.ts";
import { etuiTuck } from "./etui-tuck.ts";
import { mailer0427 } from "./mailer-0427.ts";
import { rsc0201 } from "./rsc-0201.ts";

// Panel geometry of each box model; names, sizes, limits and board grades are in
// seed/configurator.json (config_models).

export const boxModels: Record<string, BoxModel> = {
  [mailer0427.id]: mailer0427,
  [rsc0201.id]: rsc0201,
  [etuiTuck.id]: etuiTuck,
};
