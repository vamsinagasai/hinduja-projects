![Hinduja Kanakala, web developer. Six projects you can open, click and run.](docs/images/banner.png)

# Six projects by Hinduja Kanakala

I am a computer science graduate from VIT Chennai, looking for web development work in Hyderabad or remote.
My site is [hinduja-kanakala.netlify.app](https://hinduja-kanakala.netlify.app) and you can reach me on [LinkedIn](https://www.linkedin.com/in/hinduja-kanakala/).

**Short on time?** Open [PlaceShare](placeshare), then read how it [stops double bookings](placeshare/README.md#decisions-worth-a-look).

<table>
<tr>
<td width="50%" valign="top">
<a href="placeshare"><img src="docs/images/placeshare-plan.png" alt="PlaceShare: a drawn floor plan with free and taken desks"></a>
<h3><a href="placeshare">PlaceShare</a></h3>
<a href="https://hinduja-kanakala.netlify.app/placeshare/">Try it</a>. Book a desk from a drawn floor plan. The database itself refuses a double booking, even when six people press the button together.
<br><br><b>PHP, SQL, JavaScript, HTML, CSS</b>
</td>
<td width="50%" valign="top">
<a href="seva-desk"><img src="docs/images/seva-desk-home.png" alt="Seva Desk: volunteer drives as illustrated cards"></a>
<h3><a href="seva-desk">Seva Desk</a></h3>
Run volunteer drives: shifts, fair waiting lists, live check-in and certificates. Tested with 50 people racing for 5 places.
<br><br><b>Java 21, Spring Boot, SQL</b>
</td>
</tr>
<tr>
<td valign="top">
<a href="doodle-kit"><img src="docs/images/doodle-kit-parts.png" alt="Doodle Kit: live components on coloured cards"></a>
<h3><a href="doodle-kit">Doodle Kit</a></h3>
<a href="https://hinduja-kanakala.netlify.app/doodle-kit/">Try it</a>. Nine accessible web components with no dependencies. Try the page with your mouse unplugged.
<br><br><b>JavaScript, web components, accessibility</b>
</td>
<td valign="top">
<a href="evidence-kit"><img src="docs/images/evidence-kit-report.png" alt="Evidence Kit: a sealed snapshot report with a smiling folder"></a>
<h3><a href="evidence-kit">Evidence Kit</a></h3>
<a href="https://hinduja-kanakala.netlify.app/evidence-kit/">See a sample report</a>. Take a snapshot of your own computer, seal it, and see exactly which file was touched later.
<br><br><b>Python, security</b>
</td>
</tr>
<tr>
<td valign="top">
<a href="knee-xray"><img src="docs/images/knee-xray-app.png" alt="Knee X-ray: a drawn knee with a heatmap and a grade from 0 to 4"></a>
<h3><a href="knee-xray">Knee X-ray</a></h3>
<a href="https://hinduja-kanakala.netlify.app/knee-xray/">Try it</a>. Two networks grade a knee from 0 to 4 and show where they looked. A demo trained on drawn pictures.
<br><br><b>Python, PyTorch, FastAPI, JavaScript</b>
</td>
<td valign="top">
<a href="chest-xray"><img src="docs/images/chest-xray-app.png" alt="Chest X-ray: drawn lungs with a heatmap over a hazy patch"></a>
<h3><a href="chest-xray">Chest X-ray</a></h3>
<a href="https://hinduja-kanakala.netlify.app/chest-xray/">Try it</a>. A small network, written layer by layer, that looks for hazy patches in lungs. A demo trained on drawn pictures.
<br><br><b>Python, PyTorch, FastAPI, JavaScript</b>
</td>
</tr>
</table>

## Run one

Each project runs on its own, and its README has the exact steps. These two need nothing but the language itself:

```sh
php -S 127.0.0.1:8000 -t placeshare/public                            # PlaceShare, PHP 8.2 or newer
python3 -m http.server 8806 --bind 127.0.0.1 -d doodle-kit            # Doodle Kit
```

## What they have in common

- **The hard part is tested.** Two people booking one desk, a sealed file edited by a single byte, a form filled in without a mouse. The same tests run on GitHub for every change.
- **They work on a phone and with a keyboard.**
- **Each README lists its limits**, including what has not been tested.
- **They share one look.** Colours, buttons and Lappy the laptop live in [`brand/`](brand), and [`sync_brand.py`](scripts/sync_brand.py) copies them into each project so every folder still works alone.

## About this repository

PlaceShare, the forensic tool and the two X-ray projects go back to work I did as a student in 2023 and 2024. The code here is new. It was written in December 2026 with the help of Claude Code, an AI coding tool, and is not the original student or internship code. Seva Desk and Doodle Kit are new projects.

All people, bookings and computers shown are made up. The X-ray demos are not for medical use.
