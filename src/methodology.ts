/**
 * Methodology explainer (PRD §5.4). Uses a native <dialog> for a
 * keyboard-accessible, focus-trapping modal without guessing a component API.
 * Content spells out the 30% caveat, the signal hierarchy, the blocked flag,
 * and the conflict rule so a leadership reader understands what a color means.
 */

let dialog: HTMLDialogElement | null = null;

function buildDialog(): HTMLDialogElement {
  const el = document.createElement('dialog');
  el.className = 'methodology-dialog';
  el.setAttribute('aria-labelledby', 'methodology-title');
  el.innerHTML = `
    <div class="methodology-dialog__inner">
      <div class="methodology-dialog__header">
        <h2 id="methodology-title">How to read this dashboard</h2>
        <button type="button" class="methodology-dialog__close" aria-label="Close methodology">✕</button>
      </div>
      <div class="methodology-dialog__body">
        <h3>The traffic-light rubric</h3>
        <p>The red / yellow / green color is this rubric applied to the automated score (below):</p>
        <ul class="methodology-dialog__rubric">
          <li><span class="dot dot--red"></span> <strong>Red</strong> — 0–40%</li>
          <li><span class="dot dot--yellow"></span> <strong>Yellow</strong> — 41–79%</li>
          <li><span class="dot dot--green"></span> <strong>Green</strong> — 80–100%</li>
        </ul>

        <h3>Manual and automated scores</h3>
        <p>
          Each site shows two scores, side by side, never blended into one number: a
          <strong>manual</strong> score from a person, and an <strong>automated</strong> score from
          a scanner.
        </p>
        <ol class="methodology-dialog__chain">
          <li><strong>Manual score</strong> — the newest dated result between a <strong>team override</strong> (set by the accessibility team, with a written justification) and the latest <strong>Axe Auditor</strong> score (a comprehensive manual test). An undated team override yields to any dated Auditor score; when neither is dated, the team override wins. Only the latest Auditor score is shown here — earlier audits still appear on the trend chart.</li>
          <li><strong>Automated score</strong> — <strong>axe Monitor</strong> (Deque), or <strong>SiteImprove</strong> when axe Monitor has no score for the site. axe Monitor is also our source for grouping sites by agency. Pages tested and open issues both come from this side.</li>
          <li>If neither score exists, the site is <strong>Not scored</strong>.</li>
        </ol>
        <p>
          The <strong>red / yellow / green color, the summary chart, and every rollup read only
          the automated score</strong>, mapped through the rubric above — a manual score never
          changes the color. A manual audit ages: a nine-month-old result says little about a
          site today, so it informs the picture without setting it. A site with no automated
          score reads as <strong>Not scored</strong>, whatever its manual score shows.
        </p>
        <p>
          The <strong>Manual source</strong> column names what supplied the manual score — a team
          override, with its justification, or a link to the Axe Auditor report — and the month
          it’s from. The <strong>Automated source</strong> column names axe Monitor or
          SiteImprove and carries <strong>Pages tested</strong> and <strong>Open issues</strong>:
          the number of pages the score rests on (pages axe Monitor tested in its latest run, or
          pages in SiteImprove’s index — the two are not comparable). The <strong>?full</strong>
          view shows every underlying source side by side.
        </p>

        <h3>Open issues and severity</h3>
        <p>
          <strong>Issues</strong> is the number of open problems axe Monitor found in a site’s
          latest run, with the <strong>critical + serious</strong> share called out as the
          fix-first load. Selecting the number opens the site’s <strong>issue profile</strong>:
          the count by severity (critical, serious, moderate, minor), issues per page tested, the
          most frequent failing rules with a link to each rule’s fix guidance, and the manual audit
          history. Rule rankings come from the run’s issue list; for very large sites the
          generator reads the first 10,000 issues and says so. These counts are automated
          findings only — they size the work a scanner can see, not everything a manual test
          will find.
        </p>

        <h3>Portfolio links</h3>
        <p>
          Add <strong>?dct=Name</strong> to the address (a surname is enough when it is
          unambiguous) to open straight into one portfolio: its summary strip, the filtered site
          table, and the trend scoped to it. The table filters keep the address in step, so any
          view can be copied and shared.
        </p>

        <h3>Automated testing catches ~30% of issues</h3>
        <p>
          The axe Monitor and SiteImprove scores are <strong>automated</strong>. Automated tools
          reliably detect only about <strong>30%</strong> of accessibility barriers. The remaining
          ~70% — keyboard traps, meaningful reading order, whether alt text is <em>correct</em>,
          screen-reader usability of complex widgets — require <strong>manual review by a person</strong>.
          The team and auditor scores come from exactly that kind of manual review.
        </p>
        <p class="methodology-dialog__callout">
          A green automated score means <strong>“no automated blockers detected,”</strong> not
          “this site is accessible.” Do not treat any number here as a compliance determination.
        </p>

        <h3>The “blocked” flag</h3>
        <p>
          A site is <strong>blocked</strong> when it could not be scanned or scored at all (for
          example, it sits behind authentication). Blocked no longer forces a Red color — a site
          with no score is simply counted as <strong>Not scored</strong>. The reason a site was
          blocked is kept as an internal note and is not shown here.
        </p>

        <h3>Unattributed</h3>
        <p>
          Sites whose owning agency could not be resolved are grouped as
          <strong>Unattributed</strong>. This bucket will shrink over time as attribution improves.
        </p>

        <h3>DCT portfolios</h3>
        <p>
          Each agency is served by a <strong>Deputy Commissioner for Technology (DCT)</strong>.
          The rollup chart groups sites by DCT portfolio by default, labeling each bar with the
          portfolio’s agencies. Portfolios are maintained by the accessibility team in a
          hand-edited file, checked periodically against
          <a href="https://its.ny.gov/dcts" target="_blank" rel="noopener">its.ny.gov/dcts</a>
          rather than read from that page automatically. Agencies outside any portfolio
          (authorities, the courts, the Legislature, and similar) appear as
          <strong>No DCT assigned</strong>.
        </p>

        <h3>Monthly trend</h3>
        <p>
          Every monthly refresh is kept as a snapshot. The trend chart plots the
          <strong>average automated score</strong> per month (axe Monitor, or SiteImprove where
          that is the only automated source) and marks each <strong>manual Axe Auditor audit</strong>
          in the month it was recorded. Months before the first snapshot are backfilled from
          axe Monitor’s run history, so they hold automated scores only and may cover fewer sites.
        </p>

        <h3>Scope</h3>
        <p>
          This is a <strong>monthly snapshot</strong>. It shows site/domain-level results only —
          no page-level detail and no PDF accessibility data (both out of scope for this phase).
        </p>
      </div>
    </div>
  `;

  el.querySelector('.methodology-dialog__close')?.addEventListener('click', () =>
    el.close(),
  );
  // Close when the backdrop (the dialog element itself, outside its inner box) is clicked.
  el.addEventListener('click', (e) => {
    if (e.target === el) el.close();
  });
  return el;
}

export function openMethodology(): void {
  const root = document.getElementById('methodology-root');
  if (!root) return;
  if (!dialog) {
    dialog = buildDialog();
    root.appendChild(dialog);
  }
  dialog.showModal();
}
