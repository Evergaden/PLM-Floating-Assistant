/* Prepend an inspectionJob with input files and an output path before running with Photoshop -r. */
(function () {
    var oldDialogs = app.displayDialogs;
    var oldUnits = app.preferences.rulerUnits;
    var report = [];
    app.displayDialogs = DialogModes.NO;
    app.preferences.rulerUnits = Units.PIXELS;

    function tryRead(read) {
        try { return read(); } catch (_) { return null; }
    }

    function readLayers(layers, output, parentVisible) {
        for (var index = 0; index < layers.length; index++) {
            var layer = layers[index];
            var visible = parentVisible && layer.visible;
            if (layer.typename === 'LayerSet') {
                readLayers(layer.layers, output, visible);
            } else if (layer.kind === LayerKind.TEXT) {
                var text = layer.textItem;
                output.push([
                    tryRead(function () { return layer.id; }),
                    visible,
                    tryRead(function () { return String(text.kind); }),
                    tryRead(function () { return String(text.font); }),
                    tryRead(function () { return text.size.as('pt'); }),
                    tryRead(function () { return text.contents.length; })
                ]);
            }
        }
    }

    function quoted(value) {
        if (value === null) return 'null';
        return '"' + String(value).replace(/[\\"\u0000-\u001f]/g, function (character) {
            if (character === '"' || character === '\\') return '\\' + character;
            return '\\u' + ('0000' + character.charCodeAt(0).toString(16)).slice(-4);
        }) + '"';
    }

    function exportFace(source, face) {
        var copy = source.duplicate('Packaging reference panel', false);
        try {
            var bounds = [];
            for (var point = 0; point < face.boundsPx.length; point++) bounds.push(UnitValue(face.boundsPx[point], 'px'));
            copy.crop(bounds);
            copy.flatten();
            if (copy.mode !== DocumentMode.RGB) copy.changeMode(ChangeMode.RGB);
            copy.saveAs(new File(face.destination), new PNGSaveOptions(), true, Extension.LOWERCASE);
        } finally {
            copy.close(SaveOptions.DONOTSAVECHANGES);
        }
    }

    function editAndSave(source, destination) {
        var copy = source.duplicate('Packaging text edit verification', false);
        try {
            function firstVisibleText(layers) {
                for (var index = 0; index < layers.length; index++) {
                    var layer = layers[index];
                    if (!layer.visible) continue;
                    if (layer.typename === 'LayerSet') {
                        var found = firstVisibleText(layer.layers);
                        if (found) return found;
                    } else if (layer.kind === LayerKind.TEXT && layer.textItem.contents) {
                        return layer;
                    }
                }
                return null;
            }
            var textLayer = firstVisibleText(copy.layers);
            if (!textLayer) throw new Error('No editable visible text in the proof');
            textLayer.textItem.contents += '\rQA_EDIT_ROUND_TRIP';
            var options = new PhotoshopSaveOptions();
            options.layers = true;
            options.embedColorProfile = false;
            var target = new File(destination);
            if (target.exists) throw new Error('Round-trip target already exists');
            copy.saveAs(target, options, true, Extension.LOWERCASE);
        } finally {
            copy.close(SaveOptions.DONOTSAVECHANGES);
        }
    }

    try {
        for (var index = 0; index < inspectionJob.files.length; index++) {
            var source = new File(inspectionJob.files[index]);
            var document = null;
            try {
                var openedHere = true;
                for (var openIndex = 0; openIndex < app.documents.length; openIndex++) {
                    try {
                        if (app.documents[openIndex].fullName.fsName === source.fsName) {
                            document = app.documents[openIndex];
                            openedHere = false;
                            break;
                        }
                    } catch (_) {
                        // A new unsaved document has no persistent path.
                    }
                }
                if (openedHere) document = app.open(source);
                var layers = [];
                readLayers(document.layers, layers, true);
                var face = inspectionJob.faceExports && inspectionJob.faceExports[index];
                if (face) exportFace(document, face);
                var roundTrip = inspectionJob.roundTrips && inspectionJob.roundTrips[index];
                if (roundTrip) editAndSave(document, roundTrip);
                var rows = [];
                for (var row = 0; row < layers.length; row++) {
                    var layer = layers[row];
                    rows.push('[' + [
                        layer[0] === null ? 'null' : layer[0],
                        layer[1],
                        quoted(layer[2]),
                        quoted(layer[3]),
                        layer[4] === null || !isFinite(layer[4]) ? 'null' : layer[4],
                        layer[5] === null ? 'null' : layer[5]
                    ].join(',') + ']');
                }
                report.push('{"file":' + quoted(source.fsName) +
                    ',"width":' + document.width.as('px') +
                    ',"height":' + document.height.as('px') +
                    ',"dpi":' + document.resolution +
                    ',"mode":' + quoted(document.mode) +
                    ',"profile":' + quoted(tryRead(function () { return document.colorProfileName; })) +
                    ',"textLayers":[' + rows.join(',') + ']}');
            } catch (error) {
                report.push('{"file":' + quoted(source.fsName) + ',"error":' + quoted(error.message) + '}');
            } finally {
                if (document && openedHere) document.close(SaveOptions.DONOTSAVECHANGES);
            }
        }
    } finally {
        app.preferences.rulerUnits = oldUnits;
        app.displayDialogs = oldDialogs;
        var output = new File(inspectionJob.output);
        output.encoding = 'UTF8';
        if (output.open('w')) {
            output.write('[' + report.join(',\n') + ']\n');
            output.close();
        }
    }
}());
