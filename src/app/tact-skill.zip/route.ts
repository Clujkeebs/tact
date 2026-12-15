import { tactSkillZip } from "@/lib/zip";

export function GET() {
  return new Response(new Uint8Array(tactSkillZip()), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": 'attachment; filename="tact-skill.zip"',
      "cache-control": "public, max-age=3600",
    },
  });
}
