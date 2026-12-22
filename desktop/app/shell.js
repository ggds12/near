const $ = (id) => document.getElementById(id);
const say = {
  current: () => "NEAR is up to date",
  checking: () => "Checking for updates…",
  downloading: (u) => "Downloading NEAR " + u.version + "…",
  ready: (u) => "Restart to update to NEAR " + u.version,
  installer: (u) => "NEAR " + u.version + " needs a new installer",
  offline: () => "Could not check for updates. Click to try again",
};
let shown = "";
near.listen((state) => {
  const root = document.documentElement;
  root.style.setProperty("--base", state.base);
  root.toggleAttribute("data-light", state.light);
  root.toggleAttribute("data-mac", state.mac);
  $("menu").hidden = state.mac;
  $("where").textContent =
    state.screen === "near" ? state.server.replace("https://", "") : "";
  for (const id of ["loading", "error", "choose"])
    $(id).hidden = state.screen !== id;
  $("message").textContent = state.message;
  if (state.screen === "choose" && shown !== "choose") {
    $("problem").textContent = "";
    $("address").value = state.server;
  }
  shown = state.screen;

  const { update } = state;
  const button = $("update");
  button.dataset.status = update.status;
  button.style.setProperty("--done", (update.progress ?? 0) * 100);
  const text = say[update.status](update);
  button.ariaLabel = text;
  button.title = [
    text,
    ...(update.notes ?? []).map((note) => "• " + note),
    "Installed: " + state.version,
  ].join("\n");
  $("label").textContent =
    { ready: "Update", installer: "Download" }[update.status] ?? "";
});
$("menu").onclick = near.menu;
$("update").onclick = near.update;
$("retry").onclick = near.retry;
$("move").onclick = near.move;
$("local").onclick = () => near.choose();
$("remote").onsubmit = async (event) => {
  event.preventDefault();
  const button = event.target.querySelector("button");
  button.disabled = true;
  $("problem").textContent = "";
  $("problem").textContent = await near.choose($("address").value);
  button.disabled = false;
};
