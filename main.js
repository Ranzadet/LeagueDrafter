import renderNavbar from "./components/Navbar.js";
import renderHome from "./components/Home.js";
import renderTeamProfile from "./components/TeamProfile.js";
import renderGenerateDraft from "./components/GenerateDraft.js";
import renderDraftResult from "./components/DraftResult.js";
import renderViewTeam from "./components/ViewTeam.js";

const params = new URLSearchParams(window.location.search);
const page = params.get("page") || "home";

document.querySelector(".navbar").innerHTML = renderNavbar(page);

if (page === "teams") {
  renderTeamProfile();

} else if (page === "generate") {
  renderGenerateDraft();

} else if (page === "draft") {
  renderDraftResult();

} else if (page === "viewteam") {
  renderViewTeam();

} else {
  renderHome();
}