# Survival probability vs. validated skill scores and simulated vitals in a browser-based open-appendectomy training simulator

Research date: 2026-12-16. All web searches used generic terms only. Older studies are marked with their year.

---

## 1. Validity: can simulator performance on generic anatomy become a meaningful patient survival or cure probability?

### Takeaway
No. The best evidence (Birkmeyer 2013, NEJM) links **peer-rated skill of practising surgeons on real operations** to **risk-adjusted population complication rates**. It is an association across 20 surgeons and one procedure, not a per-operation predictor. Simulator metrics have construct validity (they separate novices from experts) and skills transfer to the OR. However, systematic reviews find **no predictive validity of motion metrics for patient outcomes**, and patient-outcome effects of simulation training cannot be attributed to simulator scores. A "% chance this patient survives" computed from one simulated run on a generic model therefore has no empirical basis. Defensible outputs are skill or performance scores, error counts, and an explicitly fictional simulated-patient state.

### Cited Findings
- **Birkmeyer et al. 2013 (NEJM 369:1434-42).** 20 Michigan bariatric surgeons each submitted one self-selected video of a laparoscopic gastric bypass. At least 10 blinded peers rated each video on a 1–5 scale modified from OSATS (1 = chief-resident level, 5 = master surgeon). Ratings were compared with risk-adjusted outcomes from a registry of 10,343 patients. Summary skill ratings ranged from 2.6 to 4.8. — [PubMed 24106936](https://pubmed.ncbi.nlm.nih.gov/24106936/); [NEJM](https://www.nejm.org/doi/full/10.1056/NEJMsa1300625)
- Bottom vs. top skill quartile in that study: complications 14.5% vs 5.2%; mortality 0.26% vs 0.05%; reoperation 3.4% vs 1.6%; readmission 6.3% vs 2.7%; operating time 137 vs 98 min. The authors called the findings "preliminary" and said peer rating of skill "may be an effective strategy" for assessing proficiency. — [PubMed 24106936 abstract](https://pubmed.ncbi.nlm.nih.gov/24106936/)
- Caveats the authors and press release noted: participation was voluntary, each surgeon was rated on a single self-submitted video, and the study covered one standardised procedure. — [EurekAlert press release, Oct 2013](https://www.eurekalert.org/news-releases/791486)
- A published NEJM letter argued that the finding may not generalise to other operations, because gastric bypass uses a fairly standard technique. — [NEJM correspondence](https://www.nejm.org/doi/full/10.1056/NEJMc1313890)
- **Systematic review, motion analysis (Surg Endosc, c. 2012).** 13 studies were included. 92.3% reported construct validity. Concurrent validity was reported by one study each for ADEPT, ICSAD and ProMIS. "There was no evidence for predictive validity." The valid parameters were time, path length and number of hand movements. — [Surg Endosc, doi 10.1007/s00464-012-2631-7](https://link.springer.com/article/10.1007/s00464-012-2631-7)
- **Dawe et al. 2014 (BJS).** 27 RCTs and 7 non-randomised studies. Simulation-based training "as part of a structured programme and incorporating predetermined proficiency levels, results in skills transfer to the operative setting". The outcomes measured were OR performance (global ratings, errors), not patient survival. — [PubMed 24827930](https://pubmed.ncbi.nlm.nih.gov/24827930/)
- Dawe et al. (Annals of Surgery, c. 2013): participants trained to simulator proficiency performed with higher global assessment scores and fewer OR errors than controls. — [Annals of Surgery abstract](https://www.ovid.com/jnls/annalsofsurgery/abstract/10.1097/sla.0000000000000245~a-systematic-review-of-surgical-skills-transfer-after)
- Spiliotis et al. 2020 (RCTs, laparoscopic) noted that "the transferability of surgical skills in the real operating room is not well documented". Simulation-trained participants still outperformed untrained ones. — [Minim Invasive Surg 2020](https://onlinelibrary.wiley.com/doi/10.1155/2020/5879485)
- **Zendejas et al. 2013 (J Gen Intern Med).** 50 studies, at least 3,221 trainees and 16,742 patients. Pooled effect on patient outcomes vs. no intervention was Hedges' g 0.47 (95% CI 0.31–0.63). Vs. non-simulation instruction it was 0.36 (95% CI −0.06 to 0.78, not significant). Inconsistency was high (I² > 50%), unit-of-analysis errors were common, and validity evidence was infrequently reported. — [Springer](https://link.springer.com/article/10.1007/s11606-012-2264-5)
- A 2026 neurosurgery systematic review found that patient-level outcomes came only from uncontrolled implementation or multifaceted QI studies, "precluding attribution of outcomes to SBT alone". It concluded the evidence is more informative about training transfer than about "the predictive value of simulator scores". — [PMC13833892](https://pmc.ncbi.nlm.nih.gov/articles/PMC13833892)
- In a novice cohort, FLS and LapVR simulator metrics "may not correlate with operative performance" (GOALS) (2015). — [PMC4671314](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4671314/)
- In a 2024 BMC Med Educ study, LapSim metrics correlated poorly with instructor assessment (adjusted R² = 0.149). — [BMC Med Educ 2024](https://link.springer.com/article/10.1186/s12909-024-06090-x)
- Stress may explain incomplete transfer of simulator-acquired skill to the OR (Prabhu, Stefanidis et al., Surgery 2010). This is cited in the reference list of the transfer reviews above. — [PMC4493882 (review citing it)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4493882/)

### Inferences
- **The causal chain needed for a survival % is broken at every link.** Generic anatomy is not a patient. Webcam or mouse gestures are not instrument–tissue interaction. A single run is not a surgeon's stable skill level. Skill relates to outcomes only as an association in population rates. Nobody has validated a mapping from this simulator's events to mortality.
- Even Birkmeyer's strongest contrast (0.26% vs 0.05% mortality) is a **population rate difference between groups of experienced surgeons**. Turned into a per-run "survival probability", the honest answer for almost any run would be "about 99.x%". That would be uninformative, and it would mislead students into thinking that cutting the artery barely matters.
- **Defensible claims:** "Your simulated performance score" (if described as a composite of tracked metrics), "errors detected", "steps completed in order", "simulated blood loss in this scenario", and "in published series, complication X occurs in about Y% of real operations (population figure)".
- **Not defensible:** "Patient survival: 87%", "chance the patient is cured", or any number labelled as a probability for a patient. No validation study supports it, and on generic anatomy there is no patient.
- **Ethical angle.** The audience is students. A precise-looking survival % encourages false confidence or false alarm, and it trains learners to associate gesture quality with mortality in a way that is not evidence-based. A clearly fictional "simulated patient status" teaches cause and effect (bleeding leads to haemodynamic change) without false quantification.

### Gaps
- I found no study that validates **webcam or MediaPipe hand tracking** against established motion-analysis systems (ICSAD, electromagnetic trackers) for surgical skill. The validity of motion metrics from this input device is unknown and should be treated as formative only.
- I found no study that turns simulator scores into calibrated patient-outcome probabilities for any procedure. This absence is itself the finding.
- The JAMA Surgery follow-up (video ratings and late bariatric outcomes) and sleeve-gastrectomy replications were not retrieved, so their numbers are not reported here.

---

## 2. Regulation: how IMDRF, US FDA and EU MDR treat (a) training software and (b) software that predicts patient outcomes

### Takeaway
Across all three frameworks, classification depends on **intended purpose**. Software intended for **education or training of health professionals**, and not for the care of a specific individual patient, is **not a medical device**. The FDA explicitly lists surgical-training and CPR-simulation games as non-devices. Software intended to give **prognosis or prediction for an individual patient** is a medical device in the EU (MDR Art. 2(1) explicitly includes "prediction, prognosis"). Under MDR Rule 11 it would usually be Class IIa or higher, up to Class III if wrong information could contribute to death. A survival number about a **fictional simulated patient** in a teaching tool does not by itself change the classification. It would become a regulatory problem if the feature were described or used as predicting a real person's outcome, for example by letting users enter real patient data.

### Cited Findings
- **IMDRF (N10, 2013).** SaMD is "software intended to be used for one or more medical purposes that perform these purposes without being part of a hardware medical device". The medical purposes come from the GHTF device definition: diagnosis, prevention, monitoring, treatment or alleviation of disease, and similar. — [IMDRF SaMD Key Definitions](https://www.imdrf.org/sites/default/files/docs/imdrf/final/technical/imdrf-tech-131209-samd-key-definitions-140901.pdf)
- IMDRF also publishes a SaMD risk-categorisation framework (N12, 2014). It was not reviewed in detail. — [IMDRF N12](https://www.imdrf.org/sites/default/files/docs/imdrf/final/technical/imdrf-tech-140918-samd-framework-risk-categorization-141013.pdf)
- **FDA, education is not a device.** The FDA lists as non-devices "software functions that are intended for health care professionals to use as educational tools for medical training or to reinforce training previously received". Its examples include "surgical training videos" and "games that simulate various cardiac arrest scenarios to train health professionals in advanced CPR skills". Its reasoning is that these are not for diagnosis or treatment "by facilitating a health professional's assessment of a specific patient … or performing any clinical assessment". — [FDA: Examples of Software Functions That Are NOT Medical Devices](https://www.fda.gov/medical-devices/device-software-functions-including-mobile-medical-applications/examples-software-functions-are-not-medical-devices)
- The parent guidance is "Policy for Device Software Functions and Mobile Medical Applications" (current version Sept 2022). Intended use determines device status. — [FDA guidance page](https://www.fda.gov/regulatory-information/search-fda-guidance-documents/policy-device-software-functions-and-mobile-medical-applications)
- **FDA Clinical Decision Support (CDS) final guidance.** It was issued 6 Jan 2026 and revised 29 Jan 2026, with an FDA webinar on 11 Mar 2026. Non-device CDS must meet all four criteria of FD&C Act §520(o)(1)(E), including that it supports an HCP recommendation about a patient and lets the HCP independently review the basis. It applies to "condition-, disease-, and/or patient-specific information". — [FDA webinar deck](https://www.fda.gov/media/191561/download); [Arnold & Porter summary, Jan 2026](https://www.arnoldporter.com/en/perspectives/advisories/2026/01/fda-cuts-red-tape-on-clinical-decision-support-software)
- Source conflict on CDS: one compliance checklist says CDS interfaces should avoid "a single directive or numeric probability score". Law-firm summaries describe the 2026 update as relaxing single-recommendation outputs through enforcement discretion. The primary FDA guidance is authoritative. — [CASRAI checklist](https://casrai.org/guides/fda-cds-guidance) vs. [Arnold & Porter](https://www.arnoldporter.com/en/perspectives/advisories/2026/01/fda-cuts-red-tape-on-clinical-decision-support-software)
- **EU MDR Art. 2(1)** defines a medical device by intended purposes that include "diagnosis, prevention, monitoring, **prediction, prognosis**, treatment or alleviation of disease". "Prediction" and "prognosis" were added relative to the old MDD. — [MDR Article 2 text](https://www.medical-device-regulation.eu/2019/07/10/mdr-article-2-definitions/); [Decomplix commentary](https://decomplix.com/medical-software-mdr/)
- **MDCG 2019-11** (current version Rev.1, June 2025). Software that combines patient-specific data with knowledge to give recommendations for "diagnosis, prognosis, monitoring and treatment of individual patients" qualifies as a medical device. One example is software "to predict treatment response". A key decision step asks whether the software acts for the benefit of **individual patients**. — [MDCG 2019-11 Rev.1 (European Commission)](https://health.ec.europa.eu/document/download/b45335c5-1679-4c71-a91c-fc7a4d37f12b_en); [OpenRegulatory explainer](https://openregulatory.com/mdcg/mdcg-2019-11)
- "Educational software ≠ MD", even with video or interactive diagrams. This comes from a regulatory presentation at the Belgian regulator's (FAGG) study day, not from the guidance text itself. — [FAGG presentation PDF](https://www.fagg.be/sites/default/files/Qualification%20and%20classification%20of%20Medical%20Device%20Software%20Koen%20Cobbaert%20Phillips.pdf)
- **MDR Annex VIII, Rule 11** classes:
  - Software that provides information used to take diagnostic or therapeutic decisions is Class IIa.
  - It is Class IIb if those decisions could cause serious deterioration of health or a surgical intervention.
  - It is Class III if they could cause death or irreversible deterioration.
  - Software that monitors physiological processes is IIa, or IIb for vital parameters where variations could mean immediate danger.
  - All other software is Class I.
  - From Class IIa up, clinical evidence, a QMS and notified-body review are required.
  — [isofac Rule 11 explainer](https://isofac.fr/en/resources/mdr-ivdr/mdr-rule-11-samd-software-classification/); [Revolve Healthcare](https://revolve.healthcare/blog/rule-11-mdr)
- OpenRegulatory advises that the decisive input is the intended purpose stated in labelling, instructions and marketing. It recommends documenting the qualification decision even when the answer is "not a medical device". — [OpenRegulatory](https://openregulatory.com/mdcg/mdcg-2019-11)

### Inferences
- **(a) Pure training simulator** (generic model, no patient data, labelled for education): not a device under the FDA (explicit education exclusion), not MDSW under the MDR/MDCG logic (no individual patient, no medical purpose), and not SaMD under IMDRF (no medical purpose).
- **(b) Software that predicts a real patient's outcome** is a prognosis/prediction function. In the EU it would be MDSW, likely Class IIb–III under Rule 11, because wrong survival information could contribute to death or a surgical decision. In the US it would be a device unless it met all four non-device CDS criteria, and those require HCP-facing, patient-specific support with a transparent basis.
- **Would adding a "survival %" change classification?** Not if it is clearly about a fictional simulated patient in a training tool. The risk comes from wording and drift. Phrases like "predicts patient survival" in the UI, README, marketing or a thesis report, or features that accept real patient parameters (age, ASA, labs), would move the intended purpose toward prognosis. The safe design keeps all outputs explicitly about the simulation and the trainee's performance.
- Practical step: add a one-paragraph "intended purpose" statement to the app and repo (education only, generic anatomy, no patient data, not for clinical decisions), as OpenRegulatory recommends.

### Gaps
- I did not confirm verbatim whether the MDCG 2019-11 Rev.1 text mentions "education" or "training" software. The explicit "educational software ≠ MD" statement found comes from a regulator-hosted presentation.
- I did not review the EU AI Act or national rules. These were out of scope.
- I did not verify the exact wording of the 2026 FDA CDS guidance on numeric probability outputs. Sources conflict, as noted above.

---

## 3. Validated automatic skill metrics: OSATS, GOALS, motion analysis, error counting, and how commercial simulators score

### Takeaway
The validated building blocks are global rating scales (OSATS: 7 items, 1–5 each, maximum 35; GOALS: 5 items, maximum 25) and procedure-specific checklists. For automatic scoring, the best-supported motion metrics are **time, path length and number of movements**. Smoothness or jerk, idle time and depth are valid for some tasks. Commercial simulators report per-metric values and composite percentage scores against expert-derived proficiency benchmarks. Their weighting formulas are mostly proprietary. One published weighted composite exists: the Heidelberg VR Score, built by Delphi.

### Cited Findings
- **GOALS** has five domains, each scored on a 1–5 Likert scale (total 5–25): depth perception, bimanual dexterity, efficiency, tissue handling and autonomy. The **OSATS** global rating scale has 7 domains (maximum 35) and is used alongside a task-specific checklist. — [Vergis et al., PMC4675444](https://pmc.ncbi.nlm.nih.gov/articles/PMC4675444/); [GOALS validity study (ZGT PDF)](https://www.zgt.nl/media/5982/validity-and-reliability-of-global-operative-assessment-of-laparoscopic-skills-goals-in-novice-trainees-performing-a-laparoscopic-cholecystectomy.pdf)
- OSATS-type items used in an Osso VR RCT: Time and Motion, Instrument Handling, Knowledge of Instruments, Flow of Operation and Forward Planning, and Knowledge of Specific Procedure, on a 5-point scale plus a procedure checklist. — [MDDI](https://www.mddionline.com/augmented-virtual-reality/osso-vr-expands-its-reach-shares-study-results); [Halldale](https://www.halldale.com/safety-critical-industries/14085-osso-vr-releases-results-of-validation-study)
- In live laparoscopic cholecystectomy (N = 33), OSATS and GOALS correlated at 0.975. Both had construct validity (PGY3–5 > PGY1–2, p < .001) and Cronbach's α of 0.959 and 0.957. — [PMC4675444](https://pmc.ncbi.nlm.nih.gov/articles/PMC4675444/)
- In a porcine model, OSATS and GOALS correlated at 0.96, and GOALS bimanual dexterity correlated with OSATS instrument handling at R = 0.89. — [PMC5720594](https://pmc.ncbi.nlm.nih.gov/articles/PMC5720594/)
- **Motion metrics.** The systematic review found time, path length and number of hand movements valid, and no predictive validity. — [Surg Endosc](https://link.springer.com/article/10.1007/s00464-012-2631-7)
- Oropesa et al. 2013 (TrEndo tracker) found:
  - time, path length and depth had construct validity for all three tasks;
  - **motion smoothness** was valid for bimanual-coordination tasks and **idle time** for tactical tasks;
  - smoothness and average speed were the most task-independent;
  - the metrics are complementary and their relevance depends on the skill assessed.
  — [Surg Innov 2013](https://doi.org/10.1177/1553350612459808)
- Experts showed shorter path length and different velocity, acceleration and jerk profiles on animal-organ tasks. Idle time is defined as the period of minimal instrument movement, and it differs between novices and experts in suturing (2020). — [Surg Endosc 2020](https://link.springer.com/article/10.1007/s00464-020-07940-7)
- **ICSAD** (Imperial College Surgical Assessment Device): electromagnetic tracking of the hands plus ROVIMAS software, measuring number of movements, path length and time. Datta et al. (2001) concluded that hand-movement analysis with ICSAD "is a valid assessor of surgical experience in laboratory-based models of open surgery". — [PubMed 11708503](https://pubmed.ncbi.nlm.nih.gov/11708503/); [review PMC261663](https://pmc.ncbi.nlm.nih.gov/articles/PMC261663/)
- Experienced surgeons are "more economical in terms of the number of movements", and the global rating scale had inter-rater reliability of 0.81 in Datta's work. — [PMC261663](https://pmc.ncbi.nlm.nih.gov/articles/PMC261663/)
- In a suturing assessment scoping review, execution time and path length correlated strongly with checklist score (r = −0.712 and −0.731, p < 0.001). — [Scoping review (ResearchGate)](https://www.researchgate.net/publication/324921517_A_scoping_review_of_assessment_tools_for_laparoscopic_suturing)
- **Simbionix LAP Mentor.** Proficiency benchmarks came from 18,996 task performances by 286 novices. Proficiency was defined from the top 25% of performances, with a safety-parameter score above 95%. Benchmarks were reached in about 11 hours (6–7 two-hour sessions). — [LAP Mentor standard-setting study](https://www.academia.edu/71162226/Basic_laparoscopic_training_using_the_Simbionix_LAP_Mentor_setting_the_standards_in_the_novice_group)
- Older LAP Mentor work measured 4–12 parameters per task, and most metrics did not discriminate experts from less-skilled users. — [same source](https://www.academia.edu/71162226/Basic_laparoscopic_training_using_the_Simbionix_LAP_Mentor_setting_the_standards_in_the_novice_group)
- In one LAP Mentor assessment study, 75% of raters and 45% of residents did not want simulator metrics on the test report. Raters preferred checklists and global rating scales. — [J Surg Simulation](https://www.journalsurgicalsimulation.com/article_pdf/JSS180002.pdf)
- **Heidelberg VR Score** (published weighted composite). A Delphi process defined five categories: time, efficiency, safety, dexterity and outcome. The score was validated on LapMentor II/III; experts scored 86.5 ± 12.7 vs. novices 52.8 ± 18.3 (p < 0.001). — [Surg Endosc 2018](https://link.springer.com/article/10.1007/s00464-018-6480-x)
- **LapSim.** Its parameters have been grouped by GOALS domains into a "LapSim Score", median 86 → 88 after feedback. Correlation with instructor rating was low (adj. R² 0.149). — [BMC Med Educ 2024](https://link.springer.com/article/10.1186/s12909-024-06090-x)
- **Touch Surgery** (cognitive or decision-step app, now Medtronic) reports percentage scores per module, from real-time metrics of correct step choices.
  - Femoral nailing: novices scored a median of 41–60%, experts 72–77.5%.
  - Laparoscopic cholecystectomy: surgeons scored higher than students (e.g., 77.7% vs 69.8%), and 2–4 attempts were needed to reach 100%.
  - Medtronic lists an open-appendicectomy validation that reports face, content and construct validity.
  — [PubMed 26094504](https://pubmed.ncbi.nlm.nih.gov/26094504/); [PubMed 28281111](https://pubmed.ncbi.nlm.nih.gov/28281111/); [Medtronic literature list](https://www.medtronic.com/en-us/healthcare-professionals/specialties/touch-surgery/clinical-literature.html)
- **Osso VR.** UCLA RCT (2019, n = 20, tibial nailing): VR-trained participants scored higher on all five global-rating categories, completed 38% more checklist steps correctly and were 20% faster. The headline improvement is reported as 230% or 130% depending on the outlet. One author held company stock options, and the company helped design the study. — [MDDI](https://www.mddionline.com/augmented-virtual-reality/osso-vr-expands-its-reach-shares-study-results); [Road to VR](https://roadtovr.com/ucla-vr-surgical-training-study-osso-vr/)
- **FundamentalVR / Orbis.** A trial of a cataract (MSICS) simulator uses simulator-generated competency scores assessed with Sim-OSSCAR and includes a construct-validity comparison of novices and experts. — [ClinicalTrials.gov NCT04908072](https://clinicaltrials.gov/study/NCT04908072)

### Inferences
- **Mapping to a webcam or mouse open-appendectomy simulator** (what can be measured automatically):
  - *Time and motion / efficiency:* total time, per-step time, path length of the tracked hand or cursor tip, number of movements (velocity-threshold segmentation, as ICSAD does), idle time (velocity below a threshold for more than N seconds), smoothness (normalised jerk or spectral arc length).
  - *Instrument handling / knowledge of instruments:* correct tool chosen for each step (scalpel for the incision, clamp and ligature on the mesoappendix or artery, and so on), and tool-switch count.
  - *Flow of operation / knowledge of procedure:* step order versus the canonical sequence (checklist). Hesitation before decisions maps onto Touch Surgery-style decision scoring.
  - *Respect for tissue / safety:* the error events already planned: artery cut before ligation, cecum or ileum injury, cuts outside the target zone, and count and severity of contacts with "no-touch" structures.
  - *Not measurable:* force, tension and true depth (MediaPipe z is relative). Do not claim GOALS "depth perception" or "tissue handling" validity.
- **Suggested composite**, modelled on the Heidelberg categories: Safety (errors, heavily weighted) + Procedure (checklist completion and order) + Efficiency (time, path length, movements, idle) + Dexterity (smoothness, tremor) + Outcome (simulated blood loss, final patient state). Show sub-scores rather than only one number. Benchmark against the project's own "expert" recordings (for example, a few runs by surgeons or teachers) instead of claiming external norms. This mirrors the LAP Mentor approach of setting proficiency thresholds from reference data.
- Present the score as a **formative training score** ("Procedure score 78/100: 2 critical errors"), not as "competency" or "skill level", because the input modality is unvalidated.

### Gaps
- The full 7-item OSATS list was not retrieved verbatim. Sources confirmed 6 items: respect for tissue, time and motion, instrument handling, knowledge of instruments, flow of operation and forward planning, and knowledge of specific procedure. The 7th is commonly "use of assistants", but this was not verified in a fetched source.
- The Heidelberg VR Score's exact weights were not retrieved; only the five categories were.
- LapSim, LAP Mentor, Osso VR, Touch Surgery and FundamentalVR do not publish their internal scoring formulas in the sources found.
- I found no published validation of jerk or economy-of-motion metrics from consumer webcam hand tracking.

---

## 4. Simulated patient physiology as an alternative to a survival %: Pulse, BioGears, and hand-authored vitals

### Takeaway
**Pulse Physiology Engine** (Kitware, Apache-2.0, v4.4.0 Aug 2026) is free and actively maintained. It models haemorrhage by compartment, including SmallIntestine, LargeIntestine and Splanchnic, as a fixed rate or a 0–1 severity. Heart rate, blood pressure, cardiac output and blood volume respond in validated directions. It has Python bindings that must be built from source (no PyPI release), so the realistic route is to run it in the Django backend. There is no official browser (WASM) build; only community Unity-WebGL/emscripten builds exist. **BioGears** (Apache-2.0) is Pulse's predecessor and is less clearly maintained. For a student project, a **hand-authored vitals model driven by cumulative blood loss**, with thresholds from the ATLS haemorrhage classes, is cheaper, runs fully in the browser, and is easy to explain. Pulse can optionally be used offline to calibrate it.

### Cited Findings
- **Pulse licence.** Apache License 2.0, "free to use with no restrictions". Earlier GPL dependencies were replaced by Protocol Buffers (BSD-3). — [Pulse FAQ](https://pulse.kitware.com/_f_a_q.html); [hemorrhage methodology page](https://pulse.kitware.com/md__hemorrhage.html)
- Pulse is C++ and multi-platform, with Java, C, C# and Python interfaces. The latest version is v4.4.0 (Aug 2026). "pip install" is still listed as a planned improvement. — [Pulse version page](https://pulse.kitware.com/version.html)
- Python support has existed since v2.3.0 (Jan 2020). Local use requires a manual build following the wiki, and Kitware says it is "working towards pip install". — [Kitware: Pulse Python Support](https://www.kitware.com/pulse-python-support/); [version page](https://pulse.kitware.com/version.html)
- A third-party wrapper pinned to Pulse 4.4.0 states that Pulse has no PyPI release and must be built from source with `Pulse_PYTHON_API` enabled, against the same Python that runs the application. — [viva-pulse on GitHub](https://github.com/vivarium-collective/viva-pulse)
- **Browser.** A Kitware Discourse thread describes building Pulse static libraries with emscripten for **Unity WebGL**. The emscripten version must match Unity's (e.g., Unity 6 uses emscripten 3.1.39), and a Pulse 4.3.2 wasm build was shared there. This is not an official standalone JS/WASM package. — [Kitware Discourse: Pulse Engine on WebGL](https://discourse.kitware.com/t/pulse-engine-on-webgl-unity-build/1135)
- Pulse Explorer is a Qt desktop application, not a web application. — [Kitware/Pulse search results; Explorer wiki](https://gitlab.kitware.com/physiology/explorer/-/wikis/home#download-the-pulse-explorer)
- **Haemorrhage model.**
  - Two ways to specify a bleed: compartment plus flow rate, or compartment plus 0–1 severity. The severity method adds a resistance path so the bleed rate falls physically as pressure falls; severity 1.0 is about 90% of compartment flow.
  - Bleeds can be internal (into the abdominal cavity, raising its pressure) or external.
  - Supported compartments: Aorta, Brain, Muscle, LargeIntestine, LeftArm, LeftKidney, LeftLeg, Liver, RightArm, RightKidney, RightLeg, Skin, SmallIntestine, Splanchnic, Spleen and VenaCava.
  — [Pulse hemorrhage methodology](https://pulse.kitware.com/md__hemorrhage.html); [compartment enum](https://pulse.kitware.com/group___hemorrhage_data__e_compartment.html)
- Physiological response in Pulse:
  - MAP falls; systolic pressure falls while diastolic rises slightly;
  - cardiac output falls;
  - **heart rate rises** through the baroreceptor-driven sympathetic response;
  - blood volume and haemoglobin fall.
  - It is validated against Guyton dog data: MAP holds to about 20% loss, has a "last-ditch" plateau at about 35–45%, and blood loss above 35% is treated as hypovolemic shock.
  - Validation scenarios cover Class 1–4 haemorrhage (e.g., Class 2: 250 mL/min for 4 min).
  — [Pulse hemorrhage methodology](https://pulse.kitware.com/md__hemorrhage.html)
- In the Pulse "Class 4, no fluid" validation scenario, heart rate rose from 72 to 115 /min after about 2.7 L of haemorrhage. Oxygen saturation is available as a data request (0.976 at that point), but it has **no validation criterion** for haemorrhage. — [Pulse Class4NoFluid scenario](https://pulse.kitware.com/md__hemorrhage__class4_no_fluid.html). Note: the other baseline/engine values in that table, as extracted, look internally inconsistent (e.g., a "baseline" MAP of 47.6 mmHg), so check them on the page before reusing them.
- A SIAM News comparison reported that Pulse offered the most realistic model among the physiology engines compared. — [SIAM News](https://www.siam.org/publications/siam-news/articles/recent-developments-in-kitware-s-pulse-physiology-engine/)
- **BioGears.** Open-source, Apache 2.0, by Applied Research Associates with US DoD funding (period of performance 2013–2018). It is C++ with lumped-circuit cardiovascular and respiratory models, and haemorrhage is set with a 0–1 severity and a location (v6.3, 2018). It is used in the "Combat Medic" training game. The README still describes the release as beta, and Pulse branched from BioGears. — [BioGears core on GitHub](https://github.com/BioGearsEngine/core); [JOSS paper 2020](https://www.theoj.org/joss-papers/joss.02645/10.21105.joss.02645.pdf); [ARA press kit](https://www.ara.com/wp-content/uploads/BioGearsPressKit.pdf)
- **ATLS haemorrhage classes** (70 kg adult; a widely reproduced secondary summary, not the official ACS manual):
  - Class I: < 750 mL (< 15%), HR < 100, SBP normal.
  - Class II: 750–1500 mL (15–30%), HR 100–120, SBP normal, pulse pressure decreased, anxious.
  - Class III: 1500–2000 mL (30–40%), HR 120–140, SBP decreased, confused.
  - Class IV: > 2000 mL (> 40%), HR > 140, SBP decreased, lethargic, minimal urine output.
  — [LITFL: Major haemorrhage in trauma](https://litfl.com/major-haemorrhage-in-trauma/)
- The same LITFL summary reports a limitation: in a registry analysis (Mutschler et al.), only 9.3% of 36,504 trauma patients fitted the ATLS scheme when HR, SBP and GCS were all required. Young patients may keep a normal SBP until more than 30% loss. — [LITFL](https://litfl.com/major-haemorrhage-in-trauma/)

### Inferences
- **Recommended architecture for a free student project:**
  1. **Browser-side hand-authored model (primary).**
     - Inputs: each injury event creates a bleed source with a rate in mL/min (e.g., appendicular artery cut unligated → high rate; mesoappendix ooze → low; cecal serosal tear → low–moderate with a separate "contamination" flag).
     - Clamping or ligating the source drops its rate to zero; gauze or pressure reduces it.
     - Track cumulative blood loss against an assumed 5 L blood volume (the ATLS table implies 750 mL ≈ 15%, so about 5 L).
     - Interpolate target HR and SBP from loss % using the ATLS bands, and approach the targets with a first-order lag (time constant of tens of seconds) so the change is visible rather than instant.
     - Keep SpO2 near normal (96–99%) unless shock is severe. Pulse itself shows SpO2 about 0.976 in Class 4 haemorrhage, and SpO2 is not a haemorrhage marker. This also teaches students that SpO2 is not a haemorrhage indicator.
     - Derive a "patient condition" state (Stable / Compensating / Shock / Critical) from the ATLS class.
     - Because it is deterministic and transparent, it can be unit-tested (TDD) and explained in a thesis.
  2. **Optional Pulse calibration (secondary).** Build Pulse with the Python API in Docker on the Django host. Run offline scenarios (e.g., Splanchnic or SmallIntestine internal haemorrhage at a few rates), export HR, MAP and blood-volume curves, and fit or check the hand-authored curves against them. Live Pulse-in-Django is possible (a Celery or worker process advancing the engine and pushing vitals over WebSockets). It adds build and ops complexity, because there is no PyPI release, for little gain in a short open-appendectomy scenario.
  3. Avoid trying a browser WASM Pulse build. The only evidence is community Unity-specific builds tied to emscripten versions.
- **Consequences display (suggested):**
  - A bedside-monitor-style panel showing HR (bpm), BP (systolic/diastolic, MAP), SpO2 (%), and "Estimated blood loss: 650 mL (13% of blood volume)", with trend sparklines.
  - A colour-coded **simulated patient status** chip (Stable / Compensating / Haemorrhagic shock – Class II/III / Critical).
  - An event log ("12:41 – Appendicular artery divided before ligation → active bleeding ~150 mL/min"; "12:43 – Clamp applied → bleeding controlled").
  - Delayed consequences shown as **flags, not probabilities**: "Cecal wall injury: in real patients this raises the risk of leak and abscess; requires repair."
- Label everything with "SIMULATED PATIENT" in the panel header.

### Gaps
- Whether Pulse runs faster than real time on a typical server for a 30–60 minute scenario was not checked. Its real-time factor was not found in the sources reviewed.
- I found no peer-reviewed validation of hand-authored game vitals models, only ATLS-style tables. The suggested model is pedagogical, not physiologically validated.
- I did not find whether Pulse's haemorrhage validation includes an appendicular-artery-sized vessel. Its compartments are organ-level (e.g., Splanchnic, SmallIntestine), so a mesoappendix bleed has to be approximated.
- The exact current BioGears maintenance status was not established.

---

## 5. Real-world open appendectomy complications and rates to ground the consequence model (population figures, not per-run predictions)

### Takeaway
In real practice, appendectomy mortality is very low: under 0.1% for acute non-gangrenous appendicitis, 0.6% for gangrenous, and about 5% for perforated, according to the WSES 2020 guidelines. Open appendectomy has an overall complication rate of about 11% versus about 9% for laparoscopic, mainly wound infection, intra-abdominal abscess and ileus. Stump leak is rare (about 0.5–1%), and post-operative bleeding after laparoscopic appendectomy was about 3% in one series. These are **population rates** that vary by severity, patient risk (ASA), delay and approach. They must not be shown as the chance for a given simulated run.

### Cited Findings
- **WSES Jerusalem guidelines 2020 update** (Di Saverio et al., World J Emerg Surg 2020;15:27), with page/section references:
  - mortality is under 0.1% for acute non-gangrenous appendicitis, 0.6% for gangrenous and about 5% for perforated;
  - the perforation rate is 16–40%, higher in younger groups (40–57%) and in those over 50 (55–70%);
  - lifetime risk of acute appendicitis is 9% in the USA, 8% in Europe and 2% in Africa.
  — [WSES 2020, WJES](https://wjes.biomedcentral.com/articles/10.1186/s13017-020-00306-3) (text verified from the WSES-hosted PDF: [wses.org.uk PDF](https://www.wses.org.uk/wp-content/uploads/2020/04/acute-appendicitis-update.pdf))
- "The most common postoperative complications, such as wound infection, intra-abdominal abscess, and ileus, vary in frequency between OA (overall complication rate of 11.1%) and LA (8.7%)." — [WSES 2020](https://wjes.biomedcentral.com/articles/10.1186/s13017-020-00306-3)
- Delay (NSQIP data cited by WSES): appendectomy on hospital day 3 had 30-day mortality of 0.6% and major complications of 8%, vs. day 1 (0.1%; 3.4%) and day 2 (0.1%; 3.6%). High-ASA patients delayed to day 3 had 1.5% mortality and 14% major complications. On regression, higher ASA class and **open operation** were the only predictors of major complications. — [WSES 2020](https://wjes.biomedcentral.com/articles/10.1186/s13017-020-00306-3)
- 2018 Cochrane review (cited by WSES): laparoscopic appendectomy had advantages over open in pain, SSI, length of stay and return to activity, except for a higher intra-abdominal abscess rate in adults after LA. An elderly meta-analysis (126,237 LA vs 213,201 OA) found lower mortality, complications and SSI after LA, with a similar abscess rate. — [WSES 2020](https://wjes.biomedcentral.com/articles/10.1186/s13017-020-00306-3)
- **Mesoappendix (Statement 4.9):** there are no outcome differences between mesentery-dissection techniques (monopolar, bipolar, clips, endoloops, LigaSure, Harmonic). — [WSES 2020](https://wjes.biomedcentral.com/articles/10.1186/s13017-020-00306-3)
- **Stump closure (Statements 4.10 and 4.11):**
  - endoloops/suture ligation or polymeric clips are recommended;
  - **simple ligation is recommended over stump inversion** in both open and laparoscopic appendectomy (QoE high, 1A);
  - in a meta-analysis, polymeric clips had the lowest complication rate (2.7%);
  - in complicated appendicitis (5,934 patients, 14 studies), closure technique did not change the intra-abdominal abscess rate;
  - complicated appendicitis was the only independent risk factor for intra-abdominal abscess.
  — [WSES 2020](https://wjes.biomedcentral.com/articles/10.1186/s13017-020-00306-3)
- **Antibiotics (Statement 7.1):** a single pre-operative broad-spectrum dose 0–60 min before incision reduces wound infection and intra-abdominal abscess (Cochrane: 45 studies, 9,576 patients). In a paediatric perforated-appendicitis RCT, post-operative abscess was 11.6% (IV) vs 8.1% (oral). — [WSES 2020](https://wjes.biomedcentral.com/articles/10.1186/s13017-020-00306-3)
- **Drains (Statement 4.12):** discouraged after appendectomy for complicated appendicitis in adults, with low-quality evidence of higher 30-day morbidity and mortality. — [WSES 2020](https://wjes.biomedcentral.com/articles/10.1186/s13017-020-00306-3)
- **Stump leak** is usually cited at about 0.5–1.0% and described as rare but catastrophic. The same case report cites an RCT in complicated appendicitis with leak rates of 9.5% (LA) vs 12.8% (OA); this unusually high figure is secondary-cited and should be treated cautiously. — [PMC10394468 (case report)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10394468/)
- Complicated appendicitis with a compromised base (54 of 158 patients): one stump leak and one stump fistula, with 5 reoperations (4 for abscess, 1 for stump leak). — [PubMed 34665171](https://pubmed.ncbi.nlm.nih.gov/34665171)
- **Bleeding:**
  - 1,084 laparoscopic appendectomies: no post-operative bleeding, 3.2% conversion. — [PubMed 23856524](https://pubmed.ncbi.nlm.nih.gov/23856524)
  - A SAGES abstract reported post-operative bleeding in 3% (23 patients), 74% from the staple line; the larger staple load on the mesoappendix was the only significant factor. — [SAGES abstract](https://www.sages.org/meetings/annual-meeting/abstracts-archive/risk-factors-for-postoperative-bleeding-after-laparoscopic-appendectomy-staple-size-matters/)
- A systematic review of appendectomy complications found mean short- and long-term complication rates of 4.6% and 3.3%. Types included intra-abdominal abscess, stump leakage, stump appendicitis, SSI, seroma, wound rupture and intestinal damage. — [ResearchGate: Long-Term Complications of Appendectomy SR](https://www.researchgate.net/publication/325174749_Long-Term_Complications_of_Appendectomy_A_Systematic_Review)

### Inferences
- **Map each simulator error to a scenario consequence with teaching text:**

  | Simulator event | Immediate simulated effect | Teaching note (population evidence) |
  |---|---|---|
  | Appendicular artery or mesoappendix cut before ligation | Active bleed → EBL rises, HR up, BP down per ATLS bands until clamped or ligated | Mesoappendix vessels must be secured; post-op bleeding is about 3% in one LA series |
  | Stump not ligated, or poor ligation | No immediate vitals change; flag "stump leak risk" | Leak is rare (about 0.5–1%) but serious; simple ligation is recommended (WSES 4.11, 1A) |
  | Cecal or ileal injury | Minor bleed plus "contamination" flag; requires a repair step | Bowel injury is a recognised complication; it raises abscess and leak risk (no reliable rate found) |
  | Skipped prophylactic antibiotic (if modelled) or contamination | Flag "SSI or abscess risk increased" | Single pre-op dose reduces wound infection and abscess (WSES 7.1) |
  | Scenario severity (case setup: uncomplicated / gangrenous / perforated) | Sets baseline risk text | Mortality < 0.1% / 0.6% / about 5% (WSES 2020) |

- Display population figures as **context with citation** ("In published series…"), never multiplied by the trainee's score.

### Gaps
- No reliable peer-reviewed rate was found for **iatrogenic cecal or ileal injury during open appendectomy**. The only figure (0.3–1.5%) came from a non-peer-reviewed aggregator and was excluded.
- No large cohort was found that reports intra-operative haemorrhage from the appendicular artery specifically during open appendectomy.
- I did not retrieve open-appendectomy-specific SSI percentages from a single large modern cohort. WSES gives only the combined 11.1% overall OA complication figure plus qualitative comparisons.

---

## 6. Recommendation: what the simulator should display instead of "survival", with honest wording

### Takeaway
Replace "chance the patient will survive / be treated" with three outputs:
1. a **simulated patient status** driven by a transparent vitals model;
2. a **training performance score** with sub-scores and an error list;
3. **evidence context** with population rates, clearly separated from the trainee's run.

Add an intended-purpose disclaimer. Together these keep the app educational, avoid regulatory drift toward prognosis software, and remain truthful about what the evidence supports.

### Cited Findings
- Simulator and motion metrics have construct validity but no demonstrated predictive validity for patient outcomes. — [Surg Endosc SR](https://link.springer.com/article/10.1007/s00464-012-2631-7); [PMC13833892](https://pmc.ncbi.nlm.nih.gov/articles/PMC13833892)
- Skill and outcome associations exist only at the population level among practising surgeons. — [PubMed 24106936](https://pubmed.ncbi.nlm.nih.gov/24106936/)
- Training software is not a device. Prognosis or prediction for individual patients is a medical purpose under the EU MDR. — [FDA non-device examples](https://www.fda.gov/medical-devices/device-software-functions-including-mobile-medical-applications/examples-software-functions-are-not-medical-devices); [MDR Art. 2](https://www.medical-device-regulation.eu/2019/07/10/mdr-article-2-definitions/)
- Validated scoring approaches use global rating domains plus checklists plus time, path length and movement counts. Proficiency is benchmarked against reference performances. — [Heidelberg VR Score](https://link.springer.com/article/10.1007/s00464-018-6480-x); [LAP Mentor benchmarks](https://www.academia.edu/71162226/Basic_laparoscopic_training_using_the_Simbionix_LAP_Mentor_setting_the_standards_in_the_novice_group)
- Haemorrhage drives heart rate up and blood pressure down in a graded way (ATLS classes; Pulse validation). — [LITFL](https://litfl.com/major-haemorrhage-in-trauma/); [Pulse](https://pulse.kitware.com/md__hemorrhage.html)

### Inferences
- **Proposed post-operation debrief screen:**
  1. **"Simulated patient outcome"** (scenario result, not a probability):
     - "Simulated patient: STABLE at end of procedure", or "Simulated patient: HAEMORRHAGIC SHOCK (Class III) – bleeding was controlled after 3 min 20 s; in a real operation this would need resuscitation and possibly transfusion."
     - Final vitals and peak EBL.
  2. **"Your performance"** (training score):
     - Overall 0–100 plus sub-scores: Safety, Procedure steps, Efficiency, Dexterity.
     - Raw metrics: time, path length, movements, idle time.
     - A list of critical errors with timestamps and the "why it matters" text.
     - Comparison against reference (expert) runs recorded by the project.
  3. **"What happens in real practice"** (evidence context, cited): "Open appendectomy: about 11% of patients have a complication (WSES 2020). Mortality is under 0.1% for uncomplicated appendicitis and about 5% if perforated. These are averages for real patient populations and do **not** describe your simulated patient."
  4. **Fixed disclaimer:** "Educational simulation on a generic anatomical model. Scores reflect performance in this simulator only. Nothing on this screen predicts the outcome of any real patient or should be used for clinical decisions."
- **Wording to avoid:** "survival chance", "probability of cure", "predicted mortality", "the patient would have died with X% likelihood", and "competent / certified".
- **Wording that is acceptable:** "simulated patient status", "scenario outcome", "estimated blood loss (simulated)", "training score", "critical errors", "real-world complication rates (population data)".
- **If the project owner insists on a single "outcome" indicator**, use a categorical **scenario outcome** (e.g., "Uncomplicated recovery expected in this scenario / Complication occurred in this scenario: stump leak risk / Critical event: uncontrolled haemorrhage"). Its rules are deterministic and documented, such as "artery cut before ligation and not controlled within 2 min → Critical". This gives the "will the patient be OK?" feeling without inventing a probability.
- **Implementation split (free stack):**
  - Frontend (React/three.js): motion-metric computation from MediaPipe or mouse samples, error detection, the vitals model and monitor UI.
  - Django: persist runs, compute and store scores, serve reference benchmarks, and provide optional offline Pulse calibration scripts.
  - Keep scoring rules and vitals parameters in versioned config (JSON) so they can be cited in the project report and adjusted by a clinical advisor.

### Gaps
- No user study was found on how trainees interpret probability-style vs categorical outcome displays in surgical simulators. This UX claim rests on reasoning, not on retrieved evidence.
- No source was found that formally evaluates the ethics of showing mortality numbers in educational simulators. The ethical argument here is inferred from the validity and regulatory evidence.
