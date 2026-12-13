// The three Design areas (page text), shared by /design/ and the homepage Design strip.
// The design work itself is in src/data/design.yml.
import { join } from 'node:path';
import sharp from 'sharp';
import { design } from './data';

export const DESIGN_AREAS = [
  {
    id: 'interfaces',
    label: 'Design for building technology',
    // When the ORBIT web user interface gets its row (after the owner's journal paper), add back ", and the
    // generalizable web user interface for deploying building energy management systems" with report: 'tm4715' (the
    // intro then ends without a period: the report link and the period follow). Not before: the owner noted the
    // report has nothing to do with the CASE dashboard.
    intro: 'Interfaces and visualizations for the tools I build: web dashboards that show IoT sensor data on a BIM model in real time.',
    report: undefined,
  },
  {
    id: 'computational',
    label: 'Computational and generative design',
    intro: 'Parametric modeling in Grasshopper, and a generative-design study at Autodesk that coupled design generation with natural ventilation simulation in EnergyPlus. The study resulted in two U.S. patent applications and a SimBuild 2024 paper.',
    report: undefined,
  },
  {
    id: 'architecture',
    label: 'Architecture',
    intro: "Course studio work at Yonsei University: my graduation project for the five-year B.Arch, and a group project on streets during social distancing in my master's program.",
    report: undefined,
  },
] as const;

// Width and height of an image inside public/, read from the file (build time).
export async function imageSize(src: string): Promise<{ width: number; height: number }> {
  const m = await sharp(join(process.cwd(), 'public', src)).metadata();
  return { width: m.width!, height: m.height! };
}

// The homepage strip: the first image of the first entry in each area.
export async function designLeads() {
  const leads = [];
  for (const a of DESIGN_AREAS) {
    const d = design.find((x) => x.area === a.id);
    if (!d) continue;
    const im = d.images[0];
    leads.push({ area: a, entry: d, image: { ...im, ...(await imageSize(im.src)) } });
  }
  return leads;
}
