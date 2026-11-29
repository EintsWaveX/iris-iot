/** One icon per Cutting stage, shared by the stage tabs and the drawer's jumps. */
import type { ComponentType } from "react";
import {
  ChatsCircleIcon,
  CpuIcon,
  FileTextIcon,
  GraduationCapIcon,
  SealCheckIcon,
  TimerIcon,
  type IconProps,
} from "@phosphor-icons/react";
import type { CutStage } from "../../../../lib/recruitment/types";

export const IK_STAGE: Record<CutStage, ComponentType<IconProps>> = {
  berkas: FileTextIcon,
  tes_tulis: TimerIcon,
  wawancara: ChatsCircleIcon,
  mengajar: GraduationCapIcon,
  tubes: CpuIcon,
  penerimaan: SealCheckIcon,
};
