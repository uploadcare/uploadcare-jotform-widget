# File Uploader by Uploadcare

This repo holds stuff that drives Uploadcare Widget experience
into [JotForm](https://jotform.com/). In order to discover
the widget in `JotForm Widgets`, search for
[File Uploader by Uploadcare](https://widgets.jotform.com/widget/file_uploader_by_uploadcare).

On top of that, there's that great
[tutorial](https://uploadcare.com/docs/guides/jotform/)
dedicated to integrating our File Uploader into a web form built with
JotForm.

## Requirements

In order to use File Uploader by Uploadcare with JotForm:

* You got to be registered with both Uploadcare and JotForm.
* There should be at least one Uploadcare project set up.
	This is needed to have a `public_key` associated with a project.
* At least a single web form should be present in your JotForm account.
	You'll need that form to add our File Uploader to it.

## Installation

Please, refer to the [tutorial](https://uploadcare.com/docs/guides/jotform/)
for most of the issues regarding:

* Uploadcare and JotForm integration.
* Using and configuring our File Uploader.

More info about Uploadcare Widget itself
can be found in our
[documentation](https://uploadcare.com/docs/uploads/widget/).

## Widget v2 (File Uploader 1.x)

`widget-v2/` is built on [`@uploadcare/file-uploader`](https://github.com/uploadcare/file-uploader)
and is published as a separate JotForm widget (`widget/` stays on the legacy widget 3.x).

Register it as an iFrame widget with URL
`https://uploadcare.github.io/uploadcare-jotform-widget/widget-v2/` and these parameters:

| Parameter | Type | Value |
|---|---|---|
| `publicKey` | Textbox | Uploadcare project public key (required) |
| `solution` | Dropdown | `Regular` (button + upload panel), `Inline` (embedded drop area), `Minimal` (compact drop area) |
| `dynamicButton` | Dropdown | `Yes` (default) / `No`, Regular only: the button shows upload progress and the uploaded files; `No` is a plain button with the file names listed under it |
| `dynamicButtonViewMode` | Dropdown | `Auto` / `Menu` / `Toolbar` / `Compact` / `Plain` |
| `theme` | Dropdown | `Auto` / `Light` / `Dark` |
| `multiple` | Dropdown | `Yes` / `No` |
| `multipleMin`, `multipleMax` | Textbox | Number of files |
| `imagesOnly` | Dropdown | `Yes` / `No` |
| `accept` | Textbox | e.g. `image/*,.pdf` |
| `maxFileSize` | Textbox | Max local file size, MB |
| `sourceList` | Textbox | e.g. `local, url, camera, dropbox, gdrive` |
| `confirmUpload` | Dropdown | `Yes` / `No`, require clicking Upload before uploading |
| `filesViewMode` | Dropdown | `List` / `Grid` |
| `gridShowFileNames` | Dropdown | `Yes` / `No` |
| `cameraModes` | Textbox | `photo`, `video` or `photo, video` |
| `cameraCapture` | Dropdown | `Any` / `Front` / `Back` (mobile) |
| `maxVideoRecordingDuration` | Textbox | Seconds |
| `useCloudImageEditor` | Dropdown | `Yes` / `No` |
| `cloudImageEditorTabs` | Textbox | e.g. `crop, tuning, filters` |
| `cloudImageEditorAutoOpen` | Dropdown | `Yes` / `No`, open the editor right after an image is added |
| `cropPreset` | Textbox | e.g. `free, 1:1, 16:9` |
| `imageShrink` | Textbox | e.g. `1024x1024` |
| `cdnCname` | Textbox | Custom CDN domain, e.g. `https://cdn.example.com` |
| `locale` | Textbox | e.g. `en`, `de`, `fr` |

Empty settings keep the File Uploader defaults.

The submitted value is one CDN URL per line.

The value and its validity come from the uploader's `uc-form-input`. While files are uploading or have
failed, the widget sends an empty value and makes the field required, so the form can't be submitted without
them, also when the field is optional; the field goes back to optional once every file is uploaded or removed.

JotForm clips the widget frame to its field, so the upload panel and the dynamic button menu can't overlay
the form: the frame grows and the form makes room for them.

### Development

`npm run stand` serves the repo and opens a fake JotForm form at
`http://localhost:3005/test/stand/?publicKey=demopublickey`. Query parameters become widget
settings, `value` emulates editing a submission and `widget` loads another widget URL.
The widget runs from `127.0.0.1`, so it's cross-origin to the form, like on jotform.com.

`npm test` runs the Vitest browser-mode suite against the same fake form, with the Upload API mocked.

To try local changes on a real JotForm form, tunnel the stand (`ngrok http 3005`) and point a private
copy of the widget (left "Under Review") at `https://<tunnel>/widget-v2/`. On ngrok's free plan, click
"Visit Site" inside the field once and reload the form.

## Live demo

A live Uploadcare-enabled web form can be found
[here](https://form.jotformeu.com/61394223844356).

## Contributors

* [@Zmoki](https://github.com/Zmoki)
* [@dmitry-mukhin](https://github.com/dmitry-mukhin)
