export default async function renderHome() {
  document.querySelector("main").outerHTML = `
    <main class="home page">

      <h1>LeagueDrafter</h1>

      <section class="updates">

        <h2>Latest Updates</h2>

        <iframe
          id="patch-window"
          title="League of Legends Patch Notes"
          src="https://www.leagueoflegends.com/en-us/news/tags/patch-notes/">
        </iframe>

      </section>

    </main>
  `;
}