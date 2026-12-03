export default function renderNavbar(page) {
  return `
    <a class="brand ${page === "home" ? "active" : ""}"
       href="index.html">
       LeagueDrafter
    </a>

    <nav>

      <a class="${page === "teams" ? "active" : ""}"
         href="index.html?page=teams">
         Create Team Profile
      </a>

      <a class="${["generate", "draft"].includes(page) ? "active" : ""}"
         href="index.html?page=generate">
         Generate Drafts
      </a>

      <a class="${page === "viewteam" ? "active" : ""}"
         href="index.html?page=viewteam">
         View Team
      </a>

    </nav>
  `;
}