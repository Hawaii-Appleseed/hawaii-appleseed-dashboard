import"./modulepreload-polyfill-B5Qt9EMX.js";import{f as _,l as b}from"./loader-BKJ06btG.js";import{p as S}from"./placeNames-WSWrNG11.js";function i(e,{isPercent:t=!1,isCurrency:n=!1,decimals:r=0}={}){if(e==null||e==="")return"N/A";try{const a=parseFloat(e);return isNaN(a)?String(e):n?"$"+a.toLocaleString("en-US",{minimumFractionDigits:r,maximumFractionDigits:r}):t?a.toFixed(1)+"%":a.toLocaleString("en-US",{minimumFractionDigits:r,maximumFractionDigits:r})}catch{return String(e)}}function k(e,t,n="state",r=!0){if(e==null||t==null||t===0)return null;try{const a=parseFloat(e),o=parseFloat(t);if(isNaN(a)||isNaN(o))return null;if(a===o)return{direction:"same",value:"",pct:"",descriptor:`same as ${n} median`};const u=a>o?"up":"down",l=Math.abs(a-o),d=l/o*100,c=r?"$"+Math.round(l).toLocaleString():Math.round(l).toLocaleString();return{direction:u,value:(u==="up"?"+":"−")+c,pct:d.toFixed(1)+"%",descriptor:`${u==="up"?"above":"below"} ${n} median`}}catch{return null}}function $(e,t="households"){if(!e||e<=0)return"";const n=e/100,r=[[1,2,.5],[1,3,.333],[2,3,.666],[1,4,.25],[3,4,.75],[1,5,.2],[2,5,.4],[3,5,.6],[4,5,.8],[1,6,.166],[5,6,.833],[1,7,.142],[2,7,.285],[3,7,.428],[4,7,.571],[5,7,.714],[6,7,.857],[1,8,.125],[1,9,.111]],[a,o,u]=r.reduce((c,h)=>Math.abs(n-h[2])<Math.abs(n-c[2])?h:c),l=n-u;let d="";return Math.abs(l)>=.002&&(l>0?d=l<.01?"just over ":"over ":d=l>-.01?"just under ":"under "),`${d}${a} in ${o}${t?" "+t:""}`}function F(e){if(!e)return"Unknown";let t=e;if(t.includes(", Hawaii")){const n=t.replace(" County, Hawaii","").replace(", Hawaii","");t={Honolulu:"Honolulu County",Hawaii:"Hawaiʻi County",Maui:"Maui County",Kauai:"Kauaʻi County"}[n]||`${n} County`}else/House District|Senate District/.test(t)&&(t.includes(";")&&(t=t.split(";")[0].trim()),t=t.replace(/,?\s*Hawaii/,"").replace(/\s*\(\d{4}\)\s*/g,"").trim(),t.startsWith("House District")&&(t=t.replace("House District","State House District")),t.startsWith("Senate District")&&(t=t.replace("Senate District","State Senate District")));return t}function x(e,t){const n=(t==null?void 0:t.economic)||{},r=(t==null?void 0:t.housing)||{},a=e.median_income,o=e.median_rent,u=parseFloat(e.alice_rate)||0,l=e.snap_household_rate,d=e.snap_benefits_annual_total,c=e.snap_benefit_annual_per_household,h=c?parseFloat(c)/12:0,p=c?parseFloat(c)/365:0,v=e.rent_burden_rate,y=e.severe_rent_burden_rate;let m=e.renter_rate;if(m!=null){const g=parseFloat(m);m=g>=0&&g<=1?+(g*100).toFixed(1):+g.toFixed(1)}return{name:F(e.display_name||e.NAME||e.name),population:i(e.total_resident_population??e.total_population),medianIncome:i(a,{isCurrency:!0}),incomeVsState:k(a,n.median_income,"state",!0),medianRent:i(o,{isCurrency:!0}),rentVsState:k(o,r.median_rent,"state",!0),aliceRate:i(u,{isPercent:!0}),aliceFraction:$(u,"households")||"many households",snapRate:i(l,{isPercent:!0}),snapTotal:i(d,{isCurrency:!0}),avgMonthlyBenefit:i(h,{isCurrency:!0,decimals:2}),dailyPerHousehold:i(p,{isCurrency:!0,decimals:2}),ctcAvg:i(e.ctc_avg_amount,{isCurrency:!0}),ctcRate:i(e.ctc_participation_rate,{isPercent:!0}),eitcAvg:i(e.federal_eitc_avg_amount,{isCurrency:!0}),eitcRate:i(e.eitc_participation_rate,{isPercent:!0}),stateEitcAvg:i(e.state_eitc_avg_amount,{isCurrency:!0}),travelTime:i(e.travel_time_to_work_minutes,{decimals:1}),transitPct:i(e.public_transportation_pct,{isPercent:!0}),renterRate:m!=null?m+"%":"N/A",rentBurden:i(v,{isPercent:!0}),rentBurdenFraction:$(parseFloat(v)||0,"renters")||"N/A",severeRentBurden:i(y,{isPercent:!0}),severeRentBurdenFraction:$(parseFloat(y)||0,"renters")||"N/A",cepDisplay:e.cep_display||"N/A",cepPct:i(e.cep_percentage,{isPercent:!0}),totalSchools:e.total_schools??"N/A",cepSchools:e.cep_schools??"N/A"}}function s(e){return String(e??"").replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t])}const f={dollar:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="2" x2="12" y2="22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',utensils:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 22V11"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Z"/></svg>',bus:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6v6"/><path d="M16 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>',home:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',download:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',arrowUp:'<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="6 11 12 5 18 11"/></svg>',arrowDown:'<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="18 13 12 19 6 13"/></svg>'};function C(e){if(!e)return"";if(e.direction==="same")return`<div class="fs-stat-comparison"><span class="fs-stat-desc">${e.descriptor}</span></div>`;const t=e.direction==="up"?f.arrowUp:f.arrowDown;return`<div class="fs-stat-comparison">
    <span class="fs-stat-delta fs-stat-delta-${e.direction}">${t}<span class="fs-stat-value">${e.value}</span><span class="fs-stat-pct">(${e.pct})</span></span>
    <span class="fs-stat-desc">${e.descriptor}</span>
  </div>`}function H(e){const t=String(e??"");return t.charAt(0).toUpperCase()+t.slice(1)}function M(e){return`
    <div class="fact-sheet-container">
      <div class="fs-header">
        <div class="fs-header-text">
          <div class="fs-kicker">${e.places?s(e.name):"Fact sheet"}${e.rep?`, ${s(e.rep)}`:""}</div>
          <h1 class="fs-header-title">${s(e.places||e.name)}</h1>
          ${e.covers?`<p class="fs-covers">Covers ${s(e.covers.replace(/^P(?=ortions? of)/,"p"))}.</p>`:""}
        </div>
        <button class="fs-print-btn" onclick="window.print()">${f.download}<span>Save PDF</span></button>
      </div>

      <div class="fs-main">
        <div class="fs-did-you-know">
          <strong class="fs-dyk-rate">${s(e.aliceRate)}</strong>
          <div>
            <h3>Did you know?</h3>
            <p><strong class="fs-dyk-fraction">${s(H(e.aliceFraction))}</strong> are employed, yet struggling to make ends meet.</p>
          </div>
        </div>

        <div class="fs-stats-row">
          <div class="fs-stat-card">
            <span class="fs-stat-number">${s(e.population)}</span>
            <div class="fs-stat-label">Total Population</div>
          </div>
          <div class="fs-stat-card">
            <span class="fs-stat-number">${s(e.medianIncome)}</span>
            <div class="fs-stat-label">Median Income</div>
            ${C(e.incomeVsState)}
          </div>
          <div class="fs-stat-card">
            <span class="fs-stat-number">${s(e.medianRent)}</span>
            <div class="fs-stat-label">Median Rent</div>
            ${C(e.rentVsState)}
          </div>
        </div>

        <div class="fs-grid">
          <div class="fs-card">
            <h3><span class="fs-card-icon">${f.dollar}</span>Tax Credits</h3>
            <h4>Child Tax Credit (CTC)</h4>
            <ul>
              <li>Families who get its refundable part receive an average of <span class="fs-hi">${s(e.ctcAvg)}</span> per year. That part is claimed on <span class="fs-hi">${s(e.ctcRate)}</span> of all tax returns.</li>
            </ul>
            <h4>Federal Earned Income Tax Credit (EITC)</h4>
            <ul>
              <li>Working families who claim it receive an average of <span class="fs-hi">${s(e.eitcAvg)}</span> per year. It is claimed on <span class="fs-hi">${s(e.eitcRate)}</span> of all tax returns.</li>
            </ul>
            <h4>State Earned Income Tax Credit</h4>
            <ul>
              <li>Hawaiʻi’s state EITC, 40% of the federal credit, adds an estimated <span class="fs-hi">${s(e.stateEitcAvg)}</span> on average for working families.</li>
            </ul>
          </div>

          <div class="fs-card">
            <h3><span class="fs-card-icon">${f.utensils}</span>Food Security</h3>
            <h4>SNAP</h4>
            <ul>
              <li>About <strong>${s(e.snapRate)}</strong> of households participate in SNAP.</li>
              <li>Participating households receive an average of <span class="fs-hi">${s(e.avgMonthlyBenefit)}</span> per month—about <span class="fs-hi">${s(e.dailyPerHousehold)}</span> a day.</li>
              <li>SNAP brought <span class="fs-hi">${s(e.snapTotal)}</span> in benefits to ${s(e.name)}.</li>
            </ul>
            <h4>School Meals (CEP)</h4>
            <ul>
              <li><strong>${s(e.cepPct)}</strong> of schools (${s(e.cepSchools)} of ${s(e.totalSchools)}) provide free meals to all students through CEP.</li>
              ${e.cepSchools==="N/A"&&e.cepDisplay!=="N/A"?`<li>${s(e.cepDisplay)}</li>`:""}
            </ul>
          </div>
        </div>

        <div class="fs-grid fs-grid-second">
          <div class="fs-card">
            <h3><span class="fs-card-icon">${f.bus}</span>Transportation</h3>
            <ul>
              <li>Average travel time to work: <strong>${s(e.travelTime)} minutes</strong>.</li>
              <li><strong>${s(e.transitPct)}</strong> of workers use public transportation.</li>
              <li>Longer commutes reduce quality of life and increase costs for low-income families.</li>
            </ul>
          </div>

          <div class="fs-card">
            <h3><span class="fs-card-icon">${f.home}</span>Housing</h3>
            <ul>
              <li><strong>${s(e.renterRate)} of households</strong> are renters, with a median rent of <span class="fs-hi">${s(e.medianRent)}</span> per month.</li>
              <li><strong>${s(e.rentBurden)}</strong> of renters (${s(e.rentBurdenFraction)}) are cost-burdened, spending more than 30% of income on housing.</li>
              <li><strong>${s(e.severeRentBurden)}</strong> of renters (${s(e.severeRentBurdenFraction)}) are <em>severely</em> cost-burdened, spending more than 50%.</li>
            </ul>
          </div>
        </div>
      </div>

      <div class="fs-footer">
        <img src="/hawaii-appleseed-dashboard/assets/logo.png" class="fs-logo" alt="Hawaiʻi Appleseed Center for Law &amp; Economic Justice">
        <div class="fs-footer-url">hiappleseed.org/data-dashboard</div>
      </div>
    </div>`}const P=["state","county","house","senate"];function w(e,t){const n=document.createElement("p");n.className="fs-error",n.textContent=t,e.replaceChildren(n)}async function R(){var a;const e=new URLSearchParams(window.location.search),t=e.get("geo_id"),n=e.get("level")||"county",r=document.getElementById("factsheet-root");if(!t||!P.includes(n)){w(r,"No geography selected. Open this page from the map by clicking a region.");return}try{const[o,u,l]=await Promise.all([_(`/data/${n}.geojson`),_("/data/state_summary.json").catch(()=>({})),b().catch(()=>({}))]),d=o.features.find(v=>String(v.properties.GEOID)===String(t)||String(v.properties.geoid)===String(t));if(!d){w(r,`Geography not found: ${t}`);return}const c=x(d.properties,u),h=d.properties.house_id||d.properties.senate_id,p=h?l[`${n}_${h}`]:null;c.places=((a=S[n])==null?void 0:a[h])||"",c.rep=p?`${n==="house"?"Rep.":"Sen."} ${p.name} (${p.party})`:"",c.covers=(p==null?void 0:p.areas)||"",document.title=`Fact Sheet: ${c.name}`,r.innerHTML=M(c)}catch(o){console.error("Fact sheet error:",o),w(r,`Failed to load fact sheet: ${o.message}`)}}R();
