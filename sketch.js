/*
CM2030 Graphics Programming Coursework 2 Commentary

This p5.js application contains both required image-processing tasks in one
sketch. The opening screen uses keys 1 and 2 to select a task. In Task 1, C
opens the carousel, L tests RGB and HSB thresholding for each of the eight
supplied portraits, and S starts the animation. A two-dimensional threshold
table stores the chosen colour space and threshold values for every image.
RGB mode compares the red, green and blue channels, while HSB mode removes
pixels with low saturation and high brightness. The processed transparent
people move from left to right over a blank generated stage image, alternating
between fade-in/zoom-in/fade-out and fade-in/zoom-out/fade-out. The blank stage
image is also drawn with animated x positions so the background requirement is
met without placing another photograph behind the portraits. The title text uses
the same timing but moves right to left. The movement is calculated from x
positions rather than transformation functions.

In Task 2, P opens the panorama guide and I loads or advances through the eight
image pairs. G creates grayscale copies, E applies a 3 by 3 Sobel edge filter,
and T keeps only edge pixels above the slider threshold. N calculates each
centroid by summing the x and y positions of every remaining white pixel and
dividing by the selected-pixel count. After this point, moving the threshold
slider updates the thresholded edge images, centroids and direction in real
time. The difference between the two centroids gives dx and dy, and a small dead
zone prevents tiny changes being reported as motion. D displays the detected
direction and a large arrow. Pairs 5-8 are extra manually repositioned pairs
made from the supplied images, so all eight directions can be demonstrated.

The main Task 1 difficulty was separating pale backgrounds without removing
light clothing or skin. One universal RGB threshold was not reliable, so every
image was tested with RGB and HSB settings before choosing the cleaner result.
In Task 2, weak texture sometimes created noisy edges, so the adjustable
strong-edge threshold and empty-centroid check made the centroid calculation
more stable. Testing the task sequence kept the project on target. With more
time I would add a small calibration screen for tuning each portrait threshold
live.

My extension is Motion Compensation Preview, activated with M after direction
detection. It overlays Frame B on Frame A and animates Frame B by the inverse
of the measured dx and dy. A residual-error value falls as the images align.
This is technically useful rather than only decorative because panorama systems
must estimate motion and compensate for it before image stitching can happen,
while still using the course image-pixel and p5.js methods.
*/

var CANVAS_WIDTH = 1200;
var CANVAS_HEIGHT = 760;
var appMode = 0;
var canvasElement;
var edgeSlider;
var task1Images = [];
var task2FrameAImages = [];
var task2FrameBImages = [];
var task1;
var task2;
var blankStageBackground;
var ink = [237, 240, 235];
var dimInk = [151, 160, 159];
var panel = [31, 35, 39];
var task1Accent = [245, 177, 73];
var task2Accent = [68, 196, 214];
var focusAccent = [178, 126, 235];

// Final chosen settings: [colourSpace, c1, c2, c3].
// colourSpace 0 is RGB and colourSpace 1 is HSB.
var thresholds = [
  [1, 360, 12, 73],
  [0, 235, 235, 235],
  [1, 360, 12, 78],
  [0, 250, 250, 250],
  [1, 360, 8, 96],
  [0, 245, 245, 245],
  [1, 360, 6, 97],
  [1, 360, 12, 90]
];

// Trial values used to compare RGB and HSB separately for every portrait.
var rgbThresholdTests = [
  [225, 220, 225], [235, 235, 235], [230, 230, 230], [250, 250, 250],
  [240, 240, 240], [245, 245, 245], [245, 245, 245], [235, 230, 225]
];

var hsbThresholdTests = [
  [360, 12, 73], [360, 8, 96], [360, 12, 78], [360, 6, 97],
  [360, 8, 96], [360, 7, 97], [360, 6, 97], [360, 12, 90]
];

function preload() {
  for (var i = 1; i <= 8; i++) {
    task1Images.push(loadImage("task1-images/" + i + ".jpg"));
    task2FrameAImages.push(loadImage("task2-images/pair" + i + "_1.png"));
    task2FrameBImages.push(loadImage("task2-images/pair" + i + "_2.png"));
  }
}

function setup() {
  canvasElement = createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
  canvasElement.parent("app");
  pixelDensity(1);
  textFont("Arial");
  blankStageBackground = createBlankStageBackground(CANVAS_WIDTH, CANVAS_HEIGHT);

  edgeSlider = createSlider(20, 220, 120, 1);
  edgeSlider.parent("app");
  edgeSlider.input(function() {
    if (task2) {
      task2.updateThreshold();
    }
  });
  edgeSlider.hide();
  positionEdgeSlider();

  task1 = new CarouselTask(task1Images, thresholds, rgbThresholdTests, hsbThresholdTests);
  task2 = new PanoramaTask(task2FrameAImages, task2FrameBImages, edgeSlider);
}

function draw() {
  background(17, 20, 23);
  if (appMode === 1) {
    task1.draw();
  } else if (appMode === 2) {
    task2.draw();
  } else {
    drawHomeScreen();
  }
}

function keyPressed() {
  var pressed = key.toLowerCase();

  if (key === "1") {
    appMode = 1;
    task1.reset();
    task2.deactivate();
    return;
  }

  if (key === "2") {
    appMode = 2;
    task2.reset();
    return;
  }

  if (appMode === 1) {
    task1.handleKey(pressed);
  } else if (appMode === 2) {
    task2.handleKey(pressed);
  }
}

function windowResized() {
  positionEdgeSlider();
}

function positionEdgeSlider() {
  if (!canvasElement || !edgeSlider) {
    return;
  }
  var scale = canvasElement.elt.getBoundingClientRect().width / CANVAS_WIDTH;
  edgeSlider.position(840 * scale, 718 * scale);
  edgeSlider.style("width", 295 * scale + "px");
}

function createBlankStageBackground(w, h) {
  var stage = createGraphics(w, h);
  stage.background(20, 22, 24);
  stage.noStroke();
  stage.fill(31, 35, 39);
  stage.rect(0, 0, w, 94);
  stage.fill(task1Accent[0], task1Accent[1], task1Accent[2]);
  stage.rect(0, 86, w, 8);
  return stage;
}

class CarouselTask {
  constructor(images, selectedThresholds, rgbTests, hsbTests) {
    this.images = images;
    this.thresholds = selectedThresholds;
    this.rgbTests = rgbTests;
    this.hsbTests = hsbTests;
    this.processedImages = [];
    this.testCounts = [];
    this.stage = 0;
    this.startTime = 0;
  }

  reset() {
    this.stage = 0;
    this.startTime = 0;
  }

  handleKey(pressed) {
    if (pressed === "c") {
      this.stage = 1;
    } else if (pressed === "l" && this.stage >= 1) {
      this.processImages();
      this.stage = 2;
    } else if (pressed === "s" && this.stage >= 2) {
      this.startTime = millis();
      this.stage = 3;
    }
  }

  processImages() {
    this.processedImages = [];
    this.testCounts = [];

    for (var i = 0; i < this.images.length; i++) {
      var rgbSettings = [0].concat(this.rgbTests[i]);
      var hsbSettings = [1].concat(this.hsbTests[i]);
      var rgbResult = removePortraitBackground(this.images[i], rgbSettings);
      var hsbResult = removePortraitBackground(this.images[i], hsbSettings);

      this.testCounts.push([
        countTransparentPixels(rgbResult),
        countTransparentPixels(hsbResult)
      ]);

      this.processedImages.push(this.thresholds[i][0] === 0 ? rgbResult : hsbResult);
    }
  }

  draw() {
    if (this.stage === 0) {
      drawTaskIntro("TASK 1", "STREAMING CAROUSEL", "Press C to load the carousel screen");
      return;
    }

    if (this.stage === 1) {
      this.drawShell();
      drawCentredMessage("CAROUSEL READY", "Press L to test RGB/HSB and process all portraits");
      return;
    }

    if (this.stage === 2) {
      this.drawShell();
      this.drawThumbnailRail(0);
      drawCentredMessage("8 PORTRAITS PROCESSED", "Press S to start the animation");
      return;
    }

    this.drawAnimation();
  }

  drawShell() {
    background(18, 20, 22);
    noStroke();
    fill(31, 35, 39);
    rect(0, 0, width, 94);
    fill(task1Accent[0], task1Accent[1], task1Accent[2]);
    rect(0, 86, width, 8);
    fill(ink[0], ink[1], ink[2]);
    textAlign(LEFT, BASELINE);
    textStyle(BOLD);
    textSize(22);
    text("STREAMING CAROUSEL", 46, 44);
    fill(dimInk[0], dimInk[1], dimInk[2]);
    textStyle(NORMAL);
    textSize(14);
    text("Task 1 - portrait background removal and carousel timing", 48, 69);
  }

  drawAnimation() {
    var slideLength = 7200;
    var elapsed = millis() - this.startTime;
    var currentIndex = floor(elapsed / slideLength) % this.processedImages.length;
    var progress = (elapsed % slideLength) / slideLength;
    var motionProgress = carouselMotion(progress);
    var alphaValue = carouselAlpha(progress);
    var zoomingIn = currentIndex % 2 === 0;
    var scaleValue = zoomingIn ? lerp(0.82, 1.05, motionProgress) : lerp(1.05, 0.82, motionProgress);

    this.drawBlankBackground(progress);
    noStroke();
    fill(255, 18);
    rect(0, 95, width, 1);
    fill(task1Accent[0], task1Accent[1], task1Accent[2], 190);
    rect(0, 92, width, 3);

    var portrait = this.processedImages[currentIndex];
    var imageScale = min((430 * scaleValue) / portrait.width, (520 * scaleValue) / portrait.height);
    var drawWidth = portrait.width * imageScale;
    var drawHeight = portrait.height * imageScale;
    var restingX = width * 0.54 - drawWidth / 2;
    var personX = carouselPosition(progress, -drawWidth, restingX, width + 40);
    var personY = 620 - drawHeight;

    tint(255, alphaValue);
    image(portrait, personX, personY, drawWidth, drawHeight);
    noTint();

    var textX = carouselPosition(progress, width + 350, 55, -520);
    fill(255, alphaValue);
    textAlign(LEFT, BASELINE);
    textStyle(BOLD);
    textSize(48);
    text("FEATURED PROFILE " + nf(currentIndex + 1, 2), textX, 190);
    fill(task1Accent[0], task1Accent[1], task1Accent[2], alphaValue);
    textSize(18);
    text(zoomingIn ? "FADE IN / ZOOM IN / FADE OUT" : "FADE IN / ZOOM OUT / FADE OUT", textX + 3, 224);

    this.drawThumbnailRail(currentIndex);
    drawFooter("1 Task 1   2 Task 2   S restart animation");
  }

  drawBlankBackground(progress) {
    var x = lerp(-80, 0, progress);
    image(blankStageBackground, x - width, 0);
    image(blankStageBackground, x, 0);
  }

  drawThumbnailRail(activeIndex) {
    if (this.processedImages.length < 8) {
      return;
    }
    var thumbWidth = 88;
    var thumbHeight = 72;
    var gap = 13;
    var startX = (width - (8 * thumbWidth + 7 * gap)) / 2;
    var y = height - 112;

    for (var i = 0; i < this.processedImages.length; i++) {
      noStroke();
      fill(i === activeIndex ? color(task1Accent[0], task1Accent[1], task1Accent[2]) : color(42, 47, 49));
      rect(startX + i * (thumbWidth + gap) - 4, y - 5, thumbWidth + 8, thumbHeight + 10, 2);
      drawImageContain(this.processedImages[i], startX + i * (thumbWidth + gap), y, thumbWidth, thumbHeight);
    }
  }
}

class PanoramaTask {
  constructor(frameAImages, frameBImages, slider) {
    this.frameAImages = frameAImages;
    this.frameBImages = frameBImages;
    this.slider = slider;
    this.pairIndex = 0;
    this.stage = 0;
    this.originalFrames = [];
    this.grayFrames = [];
    this.edgeFrames = [];
    this.thresholdFrames = [];
    this.centroids = [];
    this.motion = null;
    this.wholeDirection = "";
    this.extensionRunning = false;
    this.extensionStartTime = 0;
    this.message = "";
  }

  reset() {
    this.pairIndex = 0;
    this.stage = 0;
    this.clearProcessing();
    this.slider.hide();
  }

  deactivate() {
    this.slider.hide();
  }

  clearProcessing() {
    this.originalFrames = [];
    this.grayFrames = [];
    this.edgeFrames = [];
    this.thresholdFrames = [];
    this.centroids = [];
    this.motion = null;
    this.wholeDirection = "";
    this.extensionRunning = false;
    this.extensionStartTime = 0;
    this.message = "";
  }

  selectCurrentPair() {
    this.clearProcessing();
    this.originalFrames = [this.frameAImages[this.pairIndex], this.frameBImages[this.pairIndex]];
    this.slider.hide();
  }

  handleKey(pressed) {
    if (pressed === "p") {
      this.stage = 1;
      this.pairIndex = 0;
      this.clearProcessing();
      this.slider.hide();
    } else if (pressed === "i" && this.stage >= 1) {
      if (this.stage >= 2) {
        this.pairIndex = (this.pairIndex + 1) % this.frameAImages.length;
      }
      this.selectCurrentPair();
      this.stage = 2;
    } else if (pressed === "g" && this.stage >= 2) {
      this.grayFrames = [makeGrayImage(this.originalFrames[0]), makeGrayImage(this.originalFrames[1])];
      this.stage = 3;
    } else if (pressed === "e" && this.stage >= 3) {
      this.edgeFrames = [applySobelFilter(this.grayFrames[0]), applySobelFilter(this.grayFrames[1])];
      this.stage = 4;
    } else if (pressed === "t" && this.stage >= 4) {
      this.makeThresholdFrames();
      this.stage = 5;
      this.slider.show();
      positionEdgeSlider();
    } else if (pressed === "n" && this.stage >= 5) {
      this.calculateMotion();
      this.stage = 6;
    } else if (pressed === "d" && this.stage >= 6) {
      this.extensionRunning = false;
      this.slider.show();
      positionEdgeSlider();
      this.stage = 7;
    } else if (pressed === "m" && this.stage >= 7 && this.motion) {
      this.extensionRunning = true;
      this.extensionStartTime = millis();
      this.slider.hide();
    }
  }

  updateThreshold() {
    if (this.stage >= 5 && this.edgeFrames.length === 2) {
      this.makeThresholdFrames();
      if (this.stage >= 6) {
        this.calculateMotion();
        if (this.motion) {
          this.message = "Live update: edge threshold, centroids and direction refreshed.";
        }
      } else {
        this.centroids = [];
        this.motion = null;
        this.wholeDirection = "";
        this.message = "Threshold changed. Press N for centroids.";
      }
      this.extensionRunning = false;
    }
  }

  makeThresholdFrames() {
    var thresholdValue = this.slider.value();
    this.thresholdFrames = [
      thresholdEdgeImage(this.edgeFrames[0], thresholdValue),
      thresholdEdgeImage(this.edgeFrames[1], thresholdValue)
    ];
  }

  calculateMotion() {
    this.centroids = [calculateCentroid(this.thresholdFrames[0]), calculateCentroid(this.thresholdFrames[1])];
    if (!this.centroids[0].valid || !this.centroids[1].valid) {
      this.motion = null;
      this.wholeDirection = "";
      this.extensionRunning = false;
      this.message = "No edge pixels remain in one or both frames. Lower the threshold and press N again.";
      return;
    }

    this.motion = {
      dx: this.centroids[1].x - this.centroids[0].x,
      dy: this.centroids[1].y - this.centroids[0].y
    };
    var deadZone = min(this.thresholdFrames[0].width, this.thresholdFrames[0].height) * 0.01;
    this.wholeDirection = estimateDirection(this.motion.dx, this.motion.dy, deadZone);
    this.extensionRunning = false;
    this.message = "";
  }

  draw() {
    if (this.stage === 0) {
      drawTaskIntro("TASK 2", "PANORAMA MOTION GUIDE", "Press P to load the panorama screen");
      return;
    }

    this.drawShell();
    if (this.extensionRunning) {
      this.drawMotionCompensationPreview();
      return;
    }

    if (this.stage === 1) {
      drawCentredMessage("PANORAMA GUIDE READY", "Press I to load the first image pair");
      return;
    }

    var imagesToDraw = this.originalFrames;
    var label = "ORIGINAL FRAMES";
    if (this.stage >= 5) {
      imagesToDraw = this.thresholdFrames;
      label = "THRESHOLDED STRONG EDGES";
    } else if (this.stage >= 4) {
      imagesToDraw = this.edgeFrames;
      label = "SOBEL EDGE OUTPUT";
    } else if (this.stage >= 3) {
      imagesToDraw = this.grayFrames;
      label = "GRAYSCALE FRAMES";
    }

    drawFramePair(imagesToDraw, label);
    if (this.stage >= 6 && this.motion) {
      drawCentroidMarkers(this.centroids);
      this.drawMeasurements();
    }
    if (this.stage >= 7 && this.motion) {
      drawDirectionArrow(this.wholeDirection, width / 2, 103, 110);
      this.drawDirectionLabel();
    }
    this.drawPrompt();
  }

  drawShell() {
    background(17, 22, 24);
    noStroke();
    fill(29, 36, 39);
    rect(0, 0, width, 94);
    fill(task2Accent[0], task2Accent[1], task2Accent[2]);
    rect(0, 86, width, 8);
    fill(ink[0], ink[1], ink[2]);
    textAlign(LEFT, BASELINE);
    textStyle(BOLD);
    textSize(22);
    text("PANORAMA MOTION GUIDE", 46, 42);
    fill(dimInk[0], dimInk[1], dimInk[2]);
    textStyle(NORMAL);
    textSize(14);
    text("Pair " + (this.pairIndex + 1) + " of " + this.frameAImages.length + " - staged image processing controls", 48, 68);
  }

  drawMeasurements() {
    fill(task1Accent[0], task1Accent[1], task1Accent[2]);
    noStroke();
    textAlign(CENTER, BASELINE);
    textStyle(BOLD);
    textSize(17);
    text(
      "Cx1 " + nf(this.centroids[0].x, 1, 1) + "  Cy1 " + nf(this.centroids[0].y, 1, 1) +
      "    Cx2 " + nf(this.centroids[1].x, 1, 1) + "  Cy2 " + nf(this.centroids[1].y, 1, 1),
      width / 2,
      592
    );
    text("dx = " + nf(this.motion.dx, 1, 1) + "    dy = " + nf(this.motion.dy, 1, 1), width / 2, 618);
  }

  drawDirectionLabel() {
    fill(255);
    noStroke();
    textAlign(CENTER, BASELINE);
    textStyle(BOLD);
    textSize(23);
    text(this.wholeDirection, width / 2, 650);
  }

  drawPrompt() {
    var prompts = {
      2: "Press G to convert both frames to grayscale",
      3: "Press E to apply the Sobel edge filter",
      4: "Press T to threshold the edge images",
      5: "Adjust the slider if needed, then press N for centroids",
      6: "Press D to display the direction arrow",
      7: "Press M for motion compensation preview, or I for the next pair"
    };

    noStroke();
    if (this.message) {
      fill(task1Accent[0], task1Accent[1], task1Accent[2]);
      text(this.message, 360, 690);
    }

    fill(dimInk[0], dimInk[1], dimInk[2]);
    textAlign(LEFT, BASELINE);
    textStyle(NORMAL);
    textSize(14);
    text(prompts[this.stage], 42, 714);

    if (this.stage >= 5) {
      fill(task2Accent[0], task2Accent[1], task2Accent[2]);
      textStyle(BOLD);
      text("EDGE THRESHOLD: " + this.slider.value(), 840, 703);
    }
  }

  drawMotionCompensationPreview() {
    var previewWidth = 500;
    var previewHeight = 350;
    var previewX = 350;
    var previewY = 170;
    var progress = (sin((millis() - this.extensionStartTime) * 0.002) + 1) / 2;
    var correctionX = lerp(0, -this.motion.dx, progress);
    var correctionY = lerp(0, -this.motion.dy, progress);
    var residual = dist(correctionX, correctionY, -this.motion.dx, -this.motion.dy);

    noStroke();
    fill(dimInk[0], dimInk[1], dimInk[2]);
    textAlign(CENTER, BASELINE);
    textStyle(NORMAL);
    textSize(14);
    text("MOTION COMPENSATION PREVIEW", width / 2, 147);

    fill(panel[0], panel[1], panel[2]);
    rect(previewX - 5, previewY - 5, previewWidth + 10, previewHeight + 10, 4);
    image(this.originalFrames[0], previewX, previewY, previewWidth, previewHeight);
    tint(task2Accent[0], task2Accent[1], task2Accent[2], 130);
    image(this.originalFrames[1], previewX + correctionX, previewY + correctionY, previewWidth, previewHeight);
    noTint();

    stroke(task1Accent[0], task1Accent[1], task1Accent[2]);
    strokeWeight(3);
    noFill();
    rect(previewX + correctionX, previewY + correctionY, previewWidth, previewHeight);

    noStroke();
    fill(255);
    textStyle(BOLD);
    textSize(23);
    text("INVERSE VECTOR: x " + nf(-this.motion.dx, 1, 1) + "   y " + nf(-this.motion.dy, 1, 1), width / 2, 580);
    fill(task2Accent[0], task2Accent[1], task2Accent[2]);
    textSize(15);
    text("RESIDUAL ERROR: " + nf(residual, 1, 1) + " px", width / 2, 610);
    fill(dimInk[0], dimInk[1], dimInk[2]);
    textStyle(NORMAL);
    text("Press I for the next pair, or D to return to the arrow", width / 2, 714);
  }
}

function removePortraitBackground(source, settings) {
  var output = source.get();
  output.loadPixels();

  for (var i = 0; i < output.pixels.length; i += 4) {
    var r = output.pixels[i];
    var g = output.pixels[i + 1];
    var b = output.pixels[i + 2];
    var removePixel;

    if (settings[0] === 0) {
      removePixel = r > settings[1] && g > settings[2] && b > settings[3];
    } else {
      var hsb = rgbToHsb(r, g, b);
      removePixel = hsb[0] <= settings[1] && hsb[1] < settings[2] && hsb[2] > settings[3];
    }

    if (removePixel) {
      output.pixels[i + 3] = 0;
    }
  }
  output.updatePixels();
  return output;
}

function rgbToHsb(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  var maximum = max(r, g, b);
  var minimum = min(r, g, b);
  var difference = maximum - minimum;
  var hueValue = 0;

  if (difference !== 0) {
    if (maximum === r) {
      hueValue = 60 * (((g - b) / difference) % 6);
    } else if (maximum === g) {
      hueValue = 60 * ((b - r) / difference + 2);
    } else {
      hueValue = 60 * ((r - g) / difference + 4);
    }
  }
  if (hueValue < 0) {
    hueValue += 360;
  }
  return [hueValue, maximum === 0 ? 0 : (difference / maximum) * 100, maximum * 100];
}

function countTransparentPixels(source) {
  source.loadPixels();
  var count = 0;
  for (var i = 3; i < source.pixels.length; i += 4) {
    if (source.pixels[i] === 0) {
      count++;
    }
  }
  return count;
}

function makeGrayImage(source) {
  var output = createImage(source.width, source.height);
  source.loadPixels();
  output.loadPixels();
  for (var i = 0; i < source.pixels.length; i += 4) {
    var value = 0.299 * source.pixels[i] + 0.587 * source.pixels[i + 1] + 0.114 * source.pixels[i + 2];
    output.pixels[i] = value;
    output.pixels[i + 1] = value;
    output.pixels[i + 2] = value;
    output.pixels[i + 3] = 255;
  }
  output.updatePixels();
  return output;
}

function applySobelFilter(grayImage) {
  var output = createImage(grayImage.width, grayImage.height);
  var w = grayImage.width;
  var h = grayImage.height;
  grayImage.loadPixels();
  output.loadPixels();

  for (var i = 0; i < output.pixels.length; i += 4) {
    output.pixels[i] = 0;
    output.pixels[i + 1] = 0;
    output.pixels[i + 2] = 0;
    output.pixels[i + 3] = 255;
  }

  for (var y = 1; y < h - 1; y++) {
    for (var x = 1; x < w - 1; x++) {
      var topLeft = grayImage.pixels[4 * ((x - 1) + (y - 1) * w)];
      var top = grayImage.pixels[4 * (x + (y - 1) * w)];
      var topRight = grayImage.pixels[4 * ((x + 1) + (y - 1) * w)];
      var left = grayImage.pixels[4 * ((x - 1) + y * w)];
      var right = grayImage.pixels[4 * ((x + 1) + y * w)];
      var bottomLeft = grayImage.pixels[4 * ((x - 1) + (y + 1) * w)];
      var bottom = grayImage.pixels[4 * (x + (y + 1) * w)];
      var bottomRight = grayImage.pixels[4 * ((x + 1) + (y + 1) * w)];
      var gx = -topLeft + topRight - 2 * left + 2 * right - bottomLeft + bottomRight;
      var gy = -topLeft - 2 * top - topRight + bottomLeft + 2 * bottom + bottomRight;
      var magnitude = constrain(sqrt(gx * gx + gy * gy), 0, 255);
      var index = 4 * (x + y * w);
      output.pixels[index] = magnitude;
      output.pixels[index + 1] = magnitude;
      output.pixels[index + 2] = magnitude;
    }
  }
  output.updatePixels();
  return output;
}

function thresholdEdgeImage(edgeImage, thresholdValue) {
  var output = createImage(edgeImage.width, edgeImage.height);
  edgeImage.loadPixels();
  output.loadPixels();
  for (var i = 0; i < edgeImage.pixels.length; i += 4) {
    var value = edgeImage.pixels[i] >= thresholdValue ? 255 : 0;
    output.pixels[i] = value;
    output.pixels[i + 1] = value;
    output.pixels[i + 2] = value;
    output.pixels[i + 3] = 255;
  }
  output.updatePixels();
  return output;
}

function calculateCentroid(source, xStart, yStart, xEnd, yEnd) {
  source.loadPixels();
  var left = xStart === undefined ? 0 : xStart;
  var top = yStart === undefined ? 0 : yStart;
  var right = xEnd === undefined ? source.width : xEnd;
  var bottom = yEnd === undefined ? source.height : yEnd;
  var sumX = 0;
  var sumY = 0;
  var count = 0;

  for (var y = top; y < bottom; y++) {
    for (var x = left; x < right; x++) {
      var index = 4 * (x + y * source.width);
      if (source.pixels[index] === 255) {
        sumX += x;
        sumY += y;
        count++;
      }
    }
  }

  if (count === 0) {
    return { x: 0, y: 0, count: 0, valid: false };
  }
  return { x: sumX / count, y: sumY / count, count: count, valid: true };
}

function estimateDirection(dx, dy, deadZone) {
  var horizontal = "";
  var vertical = "";
  if (dx > deadZone) {
    horizontal = "RIGHT";
  } else if (dx < -deadZone) {
    horizontal = "LEFT";
  }
  if (dy > deadZone) {
    vertical = "DOWN";
  } else if (dy < -deadZone) {
    vertical = "UP";
  }
  if (vertical && horizontal) {
    return vertical + "-" + horizontal;
  }
  return horizontal || vertical || "STILL";
}

function drawDirectionArrow(direction, centreX, centreY, length) {
  var unit = directionUnitVector(direction);
  if (unit.x === 0 && unit.y === 0) {
    return;
  }
  var startX = centreX - unit.x * length / 2;
  var startY = centreY - unit.y * length / 2;
  var endX = centreX + unit.x * length / 2;
  var endY = centreY + unit.y * length / 2;
  var headLength = 32;
  var headHalfWidth = 20;
  var baseX = endX - unit.x * headLength;
  var baseY = endY - unit.y * headLength;
  var perpendicularX = -unit.y;
  var perpendicularY = unit.x;

  noStroke();
  fill(24, 27, 30, 232);
  rect(408, 58, 384, 88, 2);
  strokeCap(ROUND);
  stroke(task2Accent[0], task2Accent[1], task2Accent[2]);
  strokeWeight(12);
  line(startX, startY, baseX + unit.x * 3, baseY + unit.y * 3);
  noStroke();
  fill(task2Accent[0], task2Accent[1], task2Accent[2]);
  triangle(
    endX,
    endY,
    baseX + perpendicularX * headHalfWidth,
    baseY + perpendicularY * headHalfWidth,
    baseX - perpendicularX * headHalfWidth,
    baseY - perpendicularY * headHalfWidth
  );
}

function directionUnitVector(direction) {
  var vectors = {
    "LEFT": { x: -1, y: 0 },
    "RIGHT": { x: 1, y: 0 },
    "UP": { x: 0, y: -1 },
    "DOWN": { x: 0, y: 1 },
    "UP-LEFT": { x: -0.707, y: -0.707 },
    "UP-RIGHT": { x: 0.707, y: -0.707 },
    "DOWN-LEFT": { x: -0.707, y: 0.707 },
    "DOWN-RIGHT": { x: 0.707, y: 0.707 }
  };
  return vectors[direction] || { x: 0, y: 0 };
}

function drawFramePair(images, label) {
  var frameWidth = 500;
  var frameHeight = 350;
  var leftX = 70;
  var rightX = 630;
  var frameY = 175;
  fill(dimInk[0], dimInk[1], dimInk[2]);
  noStroke();
  textAlign(CENTER, BASELINE);
  textStyle(NORMAL);
  textSize(14);
  text(label, width / 2, 157);
  stroke(task2Accent[0], task2Accent[1], task2Accent[2], 130);
  strokeWeight(2);
  fill(panel[0], panel[1], panel[2]);
  rect(leftX - 8, frameY - 8, frameWidth + 16, frameHeight + 16, 2);
  rect(rightX - 8, frameY - 8, frameWidth + 16, frameHeight + 16, 2);
  noStroke();
  image(images[0], leftX, frameY, frameWidth, frameHeight);
  image(images[1], rightX, frameY, frameWidth, frameHeight);
  fill(255);
  textStyle(BOLD);
  textSize(16);
  text("FRAME A", leftX + frameWidth / 2, frameY + frameHeight + 34);
  text("FRAME B", rightX + frameWidth / 2, frameY + frameHeight + 34);
}

function drawCentroidMarkers(centroids) {
  var frameX = [70, 630];
  var frameY = 175;
  for (var i = 0; i < centroids.length; i++) {
    if (!centroids[i].valid) {
      continue;
    }
    var x = frameX[i] + centroids[i].x;
    var y = frameY + centroids[i].y;
    stroke(task1Accent[0], task1Accent[1], task1Accent[2]);
    strokeWeight(3);
    noFill();
    ellipse(x, y, 24, 24);
    line(x - 18, y, x + 18, y);
    line(x, y - 18, x, y + 18);
  }
}

function carouselMotion(progress) {
  if (progress < 0.28) {
    return 0.45 * easeInOutCubic(progress / 0.28);
  }
  if (progress < 0.65) {
    return 0.45;
  }
  return lerp(0.45, 1, easeInOutCubic((progress - 0.65) / 0.35));
}

function carouselPosition(progress, startPosition, restingPosition, endPosition) {
  if (progress < 0.28) {
    return lerp(startPosition, restingPosition, easeInOutCubic(progress / 0.28));
  }
  if (progress < 0.65) {
    return restingPosition;
  }
  return lerp(restingPosition, endPosition, easeInOutCubic((progress - 0.65) / 0.35));
}

function carouselAlpha(progress) {
  if (progress < 0.2) {
    return map(progress, 0, 0.2, 0, 255);
  }
  if (progress > 0.76) {
    return map(progress, 0.76, 1, 255, 0);
  }
  return 255;
}

function easeInOutCubic(value) {
  if (value < 0.5) {
    return 4 * value * value * value;
  }
  return 1 - pow(-2 * value + 2, 3) / 2;
}

function drawImageContain(source, x, y, boxWidth, boxHeight) {
  var imageScale = min(boxWidth / source.width, boxHeight / source.height);
  var drawWidth = source.width * imageScale;
  var drawHeight = source.height * imageScale;
  image(source, x + (boxWidth - drawWidth) / 2, y + (boxHeight - drawHeight) / 2, drawWidth, drawHeight);
}

function drawHomeScreen() {
  noStroke();
  background(18, 22, 25);
  fill(31, 35, 39);
  rect(0, 0, width, 118);
  fill(task2Accent[0], task2Accent[1], task2Accent[2]);
  rect(0, 112, width * 0.58, 6);
  fill(task1Accent[0], task1Accent[1], task1Accent[2]);
  rect(width * 0.58, 112, width * 0.42, 6);
  fill(ink[0], ink[1], ink[2]);
  textAlign(LEFT, BASELINE);
  textStyle(BOLD);
  textSize(40);
  text("IMAGE PROCESSING LAB", 58, 66);
  fill(dimInk[0], dimInk[1], dimInk[2]);
  textStyle(NORMAL);
  textSize(18);
  text("CM2030 Graphics Programming - Coursework 2", 60, 95);
  drawHomeOption(85, 220, "1", "STREAMING CAROUSEL", "Background removal and animated portraits", task1Accent);
  drawHomeOption(635, 220, "2", "PANORAMA MOTION GUIDE", "Edges, centroids and motion compensation", task2Accent);
  fill(dimInk[0], dimInk[1], dimInk[2]);
  textSize(15);
  text("Press 1 or 2 to begin", 88, 682);
}

function drawHomeOption(x, y, keyLabel, title, description, accent) {
  stroke(accent[0], accent[1], accent[2], 145);
  strokeWeight(2);
  fill(panel[0], panel[1], panel[2]);
  rect(x, y, 480, 300, 3);
  noStroke();
  fill(accent[0], accent[1], accent[2]);
  rect(x + 28, y + 34, 76, 76, 2);
  fill(18, 22, 25);
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(40);
  text(keyLabel, x + 66, y + 72);
  fill(ink[0], ink[1], ink[2]);
  textAlign(LEFT, BASELINE);
  textSize(28);
  text(title, x + 32, y + 158);
  fill(dimInk[0], dimInk[1], dimInk[2]);
  textStyle(NORMAL);
  textSize(17);
  text(description, x + 34, y + 196);
  fill(accent[0], accent[1], accent[2], 180);
  rect(x + 34, y + 235, 128, 5, 1);
}

function drawTaskIntro(taskLabel, title, instruction) {
  noStroke();
  background(18, 22, 25);
  fill(taskLabel === "TASK 1" ? task1Accent[0] : task2Accent[0], taskLabel === "TASK 1" ? task1Accent[1] : task2Accent[1], taskLabel === "TASK 1" ? task1Accent[2] : task2Accent[2]);
  rect(0, 0, width, 10);
  fill(dimInk[0], dimInk[1], dimInk[2]);
  textAlign(CENTER, BASELINE);
  textStyle(BOLD);
  textSize(18);
  text(taskLabel, width / 2, 250);
  fill(ink[0], ink[1], ink[2]);
  textSize(46);
  text(title, width / 2, 320);
  fill(dimInk[0], dimInk[1], dimInk[2]);
  textStyle(NORMAL);
  textSize(18);
  text(instruction, width / 2, 378);
  drawFooter("1 Task 1   2 Task 2");
}

function drawCentredMessage(title, instruction) {
  fill(ink[0], ink[1], ink[2]);
  textAlign(CENTER, BASELINE);
  textStyle(BOLD);
  textSize(34);
  text(title, width / 2, 330);
  fill(dimInk[0], dimInk[1], dimInk[2]);
  textStyle(NORMAL);
  textSize(18);
  text(instruction, width / 2, 374);
  drawFooter("1 Task 1   2 Task 2");
}

function drawFooter(message) {
  fill(115);
  noStroke();
  textAlign(CENTER, BASELINE);
  textStyle(NORMAL);
  textSize(14);
  text(message, width / 2, height - 20);
}
