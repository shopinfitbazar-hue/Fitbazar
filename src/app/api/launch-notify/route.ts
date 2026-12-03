export function POST() {
  return Response.json({ error: "This campaign is paused." }, { status: 410 });
}
