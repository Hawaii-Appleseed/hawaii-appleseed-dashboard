import"./modulepreload-polyfill-B5Qt9EMX.js";/* empty css                  */import{f as _,l as b}from"./loader-DZjkI7RL.js";import{p as S}from"./placeNames-WSWrNG11.js";function r(e,{isPercent:t=!1,isCurrency:s=!1,decimals:o=0}={}){if(e==null||e==="")return"N/A";try{const n=parseFloat(e);return isNaN(n)?String(e):s?"$"+n.toLocaleString("en-US",{minimumFractionDigits:o,maximumFractionDigits:o}):t?n.toFixed(1)+"%":n.toLocaleString("en-US",{minimumFractionDigits:o,maximumFractionDigits:o})}catch{return String(e)}}function k(e,t,s="state",o=!0){if(e==null||t==null||t===0)return null;try{const n=parseFloat(e),c=parseFloat(t);if(isNaN(n)||isNaN(c))return null;if(n===c)return{direction:"same",value:"",pct:"",descriptor:`same as ${s} median`};const u=n>c?"up":"down",d=Math.abs(n-c),l=d/c*100,i=o?"$"+Math.round(d).toLocaleString():Math.round(d).toLocaleString();return{direction:u,value:(u==="up"?"+":"−")+i,pct:l.toFixed(1)+"%",descriptor:`${u==="up"?"above":"below"} ${s} median`}}catch{return null}}function w(e,t="households"){if(!e||e<=0)return"";const s=e/100,o=[[1,2,.5],[1,3,.333],[2,3,.666],[1,4,.25],[3,4,.75],[1,5,.2],[2,5,.4],[3,5,.6],[4,5,.8],[1,6,.166],[5,6,.833],[1,7,.142],[2,7,.285],[3,7,.428],[4,7,.571],[5,7,.714],[6,7,.857],[1,8,.125],[1,9,.111]],[n,c,u]=o.reduce((i,p)=>Math.abs(s-p[2])<Math.abs(s-i[2])?p:i),d=s-u;let l="";return Math.abs(d)>=.002&&(d>0?l=d<.01?"just over ":"over ":l=d>-.01?"just under ":"under "),`${l}${n} in ${c}${t?" "+t:""}`}function F(e){if(!e)return"Unknown";let t=e;if(t.includes(", Hawaii")){const s=t.replace(" County, Hawaii","").replace(", Hawaii","");t={Honolulu:"Honolulu County",Hawaii:"Hawaiʻi County",Maui:"Maui County",Kauai:"Kauaʻi County"}[s]||`${s} County`}else/House District|Senate District/.test(t)&&(t.includes(";")&&(t=t.split(";")[0].trim()),t=t.replace(/,?\s*Hawaii/,"").replace(/\s*\(\d{4}\)\s*/g,"").trim(),t.startsWith("House District")&&(t=t.replace("House District","State House District")),t.startsWith("Senate District")&&(t=t.replace("Senate District","State Senate District")));return t}function x(e,t){const s=(t==null?void 0:t.economic)||{},o=(t==null?void 0:t.housing)||{},n=e.median_income,c=e.median_rent,u=parseFloat(e.alice_rate)||0,d=e.snap_household_rate,l=e.snap_benefits_annual_total,i=e.snap_benefit_annual_per_household,p=i?parseFloat(i)/12:0,h=i?parseFloat(i)/365:0,g=e.rent_burden_rate,m=e.severe_rent_burden_rate;let f=e.renter_rate;if(f!=null){const $=parseFloat(f);f=$>=0&&$<=1?+($*100).toFixed(1):+$.toFixed(1)}return{name:F(e.display_name||e.NAME||e.name),population:r(e.total_resident_population??e.total_population),medianIncome:r(n,{isCurrency:!0}),incomeVsState:k(n,s.median_income,"state",!0),medianRent:r(c,{isCurrency:!0}),rentVsState:k(c,o.median_rent,"state",!0),aliceRate:r(u,{isPercent:!0}),aliceFraction:w(u,"households")||"many households",snapRate:r(d,{isPercent:!0}),snapTotal:r(l,{isCurrency:!0}),avgMonthlyBenefit:r(p,{isCurrency:!0,decimals:2}),dailyPerHousehold:r(h,{isCurrency:!0,decimals:2}),ctcAvg:r(e.ctc_avg_amount,{isCurrency:!0}),ctcRate:r(e.ctc_participation_rate,{isPercent:!0}),eitcAvg:r(e.federal_eitc_avg_amount,{isCurrency:!0}),eitcRate:r(e.eitc_participation_rate,{isPercent:!0}),stateEitcAvg:r(e.state_eitc_avg_amount,{isCurrency:!0}),travelTime:r(e.travel_time_to_work_minutes,{decimals:1}),transitPct:r(e.public_transportation_pct,{isPercent:!0}),renterRate:f!=null?f+"%":"N/A",rentBurden:r(g,{isPercent:!0}),rentBurdenFraction:w(parseFloat(g)||0,"renters")||"N/A",severeRentBurden:r(m,{isPercent:!0}),severeRentBurdenFraction:w(parseFloat(m)||0,"renters")||"N/A",cepDisplay:e.cep_display||"N/A",cepPct:r(e.cep_percentage,{isPercent:!0}),totalSchools:e.total_schools??"N/A",cepSchools:e.cep_schools??"N/A"}}function a(e){return String(e??"").replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t])}const v={dollar:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="2" x2="12" y2="22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',utensils:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 22V11"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Z"/></svg>',bus:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6v6"/><path d="M16 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>',home:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',download:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',arrowUp:'<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="6 11 12 5 18 11"/></svg>',arrowDown:'<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="18 13 12 19 6 13"/></svg>'};function C(e){if(!e)return"";if(e.direction==="same")return`<div class="fs-stat-comparison"><span class="fs-stat-desc">${e.descriptor}</span></div>`;const t=e.direction==="up"?v.arrowUp:v.arrowDown;return`<div class="fs-stat-comparison">
    <span class="fs-stat-delta fs-stat-delta-${e.direction}">${t}<span class="fs-stat-value">${e.value}</span><span class="fs-stat-pct">(${e.pct})</span></span>
    <span class="fs-stat-desc">${e.descriptor}</span>
  </div>`}function H(e){const t=String(e??"");return t.charAt(0).toUpperCase()+t.slice(1)}function M(e){return`
    <div class="fact-sheet-container">
      <div class="fs-header">
        <div class="fs-header-text">
          <div class="fs-kicker">${e.places?a(e.name):"Fact sheet"}${e.rep?`, ${a(e.rep)}`:""}</div>
          <h1 class="fs-header-title">${a(e.places||e.name)}</h1>
          ${e.covers?`<p class="fs-covers">Covers ${a(e.covers.replace(/^P(?=ortions? of)/,"p"))}.</p>`:""}
        </div>
        <div class="fs-tools"><button class="fs-print-btn" onclick="window.print()">${v.download}<span>Save PDF</span></button>${e.compare?`<a href="${a(e.compare)}">Compare with another</a>`:""}</div>
      </div>

      <div class="fs-main">
        <div class="fs-did-you-know">
          <strong class="fs-dyk-rate">${a(e.aliceRate)}</strong>
          <div>
            <h3>Did you know?</h3>
            <p><strong class="fs-dyk-fraction">${a(H(e.aliceFraction))}</strong> are employed, yet struggling to make ends meet.</p>
          </div>
        </div>

        <div class="fs-stats-row">
          <div class="fs-stat-card">
            <span class="fs-stat-number">${a(e.population)}</span>
            <div class="fs-stat-label">Total Population</div>
          </div>
          <div class="fs-stat-card">
            <span class="fs-stat-number">${a(e.medianIncome)}</span>
            <div class="fs-stat-label">Median Income</div>
            ${C(e.incomeVsState)}
          </div>
          <div class="fs-stat-card">
            <span class="fs-stat-number">${a(e.medianRent)}</span>
            <div class="fs-stat-label">Median Rent</div>
            ${C(e.rentVsState)}
          </div>
        </div>

        <div class="fs-grid">
          <div class="fs-card">
            <h3><span class="fs-card-icon">${v.dollar}</span>Tax Credits</h3>
            <h4>Child Tax Credit (CTC)</h4>
            <ul>
              <li>Families who get its refundable part receive an average of <span class="fs-hi">${a(e.ctcAvg)}</span> per year. That part is claimed on <span class="fs-hi">${a(e.ctcRate)}</span> of all tax returns.</li>
            </ul>
            <h4>Federal Earned Income Tax Credit (EITC)</h4>
            <ul>
              <li>Working families who claim it receive an average of <span class="fs-hi">${a(e.eitcAvg)}</span> per year. It is claimed on <span class="fs-hi">${a(e.eitcRate)}</span> of all tax returns.</li>
            </ul>
            <h4>State Earned Income Tax Credit</h4>
            <ul>
              <li>Hawaiʻi’s state EITC, 40% of the federal credit, adds an estimated <span class="fs-hi">${a(e.stateEitcAvg)}</span> on average for working families.</li>
            </ul>
          </div>

          <div class="fs-card">
            <h3><span class="fs-card-icon">${v.utensils}</span>Food Security</h3>
            <h4>SNAP</h4>
            <ul>
              <li>About <strong>${a(e.snapRate)}</strong> of households participate in SNAP.</li>
              <li>Participating households receive an average of <span class="fs-hi">${a(e.avgMonthlyBenefit)}</span> per month—about <span class="fs-hi">${a(e.dailyPerHousehold)}</span> a day.</li>
              <li>SNAP brought <span class="fs-hi">${a(e.snapTotal)}</span> in benefits to ${a(e.name)}.</li>
            </ul>
            <h4>School Meals (CEP)</h4>
            <ul>
              <li><strong>${a(e.cepPct)}</strong> of schools (${a(e.cepSchools)} of ${a(e.totalSchools)}) provide free meals to all students through CEP.</li>
              ${e.cepSchools==="N/A"&&e.cepDisplay!=="N/A"?`<li>${a(e.cepDisplay)}</li>`:""}
            </ul>
          </div>
        </div>

        <div class="fs-grid fs-grid-second">
          <div class="fs-card">
            <h3><span class="fs-card-icon">${v.bus}</span>Transportation</h3>
            <ul>
              <li>Average travel time to work: <strong>${a(e.travelTime)} minutes</strong>.</li>
              <li><strong>${a(e.transitPct)}</strong> of workers use public transportation.</li>
              <li>Longer commutes reduce quality of life and increase costs for low-income families.</li>
            </ul>
          </div>

          <div class="fs-card">
            <h3><span class="fs-card-icon">${v.home}</span>Housing</h3>
            <ul>
              <li><strong>${a(e.renterRate)} of households</strong> are renters, with a median rent of <span class="fs-hi">${a(e.medianRent)}</span> per month.</li>
              <li><strong>${a(e.rentBurden)}</strong> of renters (${a(e.rentBurdenFraction)}) are cost-burdened, spending more than 30% of income on housing.</li>
              <li><strong>${a(e.severeRentBurden)}</strong> of renters (${a(e.severeRentBurdenFraction)}) are <em>severely</em> cost-burdened, spending more than 50%.</li>
            </ul>
          </div>
        </div>
      </div>

      <div class="fs-footer">
        <img src="/hawaii-appleseed-dashboard/assets/logo.png" class="fs-logo" alt="Hawaiʻi Appleseed Center for Law &amp; Economic Justice">
        <div class="fs-footer-url">hiappleseed.org/data-dashboard</div>
      </div>
    </div>`}const P=["state","county","house","senate"];function y(e,t){const s=document.createElement("p");s.className="fs-error",s.textContent=t,e.replaceChildren(s)}async function N(){var n;const e=new URLSearchParams(window.location.search),t=e.get("geo_id"),s=e.get("level")||"county",o=document.getElementById("factsheet-root");if(!t||!P.includes(s)){y(o,"No geography selected. Open this page from the map by clicking a region.");return}try{const[c,u,d]=await Promise.all([_(`/data/${s}.geojson`),_("/data/state_summary.json").catch(()=>({})),b().catch(()=>({}))]),l=c.features.find(f=>String(f.properties.GEOID)===String(t)||String(f.properties.geoid)===String(t));if(!l){y(o,`Geography not found: ${t}`);return}const i=x(l.properties,u);i.name=String(i.name).replace(/\bHawaii\b/g,"Hawaiʻi").replace(/\bKauai\b/g,"Kauaʻi");const p=l.properties.house_id||l.properties.senate_id,h=p?d[`${s}_${p}`]:null;i.places=((n=S[s])==null?void 0:n[p])||"",i.rep=h?`${s==="house"?"Rep.":"Sen."} ${h.name} (${h.party})`:"",i.covers=(h==null?void 0:h.areas)||"";const g={15001:"hawaii",15003:"oahu",15007:"kauai",15009:"maui"}[l.properties.GEOID],m=p||s==="county"&&g;i.compare=m?`/hawaii-appleseed-dashboard/compare.html?level=${s}&a=${Number(m)||m}`:"",document.title=`Fact Sheet: ${i.name}`,o.innerHTML=M(i)}catch(c){console.error("Fact sheet error:",c),y(o,`Failed to load fact sheet: ${c.message}`)}}N();
