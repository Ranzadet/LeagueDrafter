export default function renderHome() {
  document.querySelector("main").outerHTML = `
    <main class="home page">
      <h1>Home Page</h1>

      <section class="updates">
        <h2>Recent Updates</h2>

        <div class="update-placeholder" aria-label="Patch updates placeholder">
          <div></div>
          <div></div>
          <div></div>
        </div>

        <a class="patch-link"
           href="https://www.leagueoflegends.com/en-us/news/tags/patch-notes/"
           target="_blank"
           rel="noopener noreferrer">
          League of Legends Patch Notes ↗
        </a>
      </section>
    </main>
  `;
}