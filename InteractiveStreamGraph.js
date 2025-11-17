console.log("InteractiveStreamGraph.js loaded");

// Color mapping for models
const colors = {
  "GPT-4": "#e41a1c",
  "Gemini": "#377eb8",
  "PaLM-2": "#4daf4a",
  "Claude": "#984ea3",
  "LLaMA-3.1": "#ff7f00"
};

// Model names in order (for consistent stacking)
const modelNames = ["GPT-4", "Gemini", "PaLM-2", "Claude", "LLaMA-3.1"];

// Parse date string - supports both ISO format (2024-01-01) and "Jan 2024" format
function parseDate(dateStr) {
  dateStr = dateStr.trim();
  
  // Try ISO format first (YYYY-MM-DD)
  const isoMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1]);
    const month = parseInt(isoMatch[2]) - 1; // JavaScript months are 0-indexed
    const day = parseInt(isoMatch[3]);
    return new Date(year, month, day);
  }
  
  // Try "MMM YYYY" format
  const months = {
    "Jan": 0, "Feb": 1, "Mar": 2, "Apr": 3, "May": 4, "Jun": 5,
    "Jul": 6, "Aug": 7, "Sep": 8, "Oct": 9, "Nov": 10, "Dec": 11
  };
  
  const parts = dateStr.split(" ");
  if (parts.length === 2) {
    const month = months[parts[0]];
    const year = parseInt(parts[1]);
    
    if (month !== undefined && !isNaN(year)) {
      return new Date(year, month, 1);
    }
  }
  
  return null;
}

// Parse CSV text
function parseCSV(csvText) {
  const lines = csvText.trim().split("\n");
  if (lines.length < 2) {
    throw new Error("CSV must have at least a header and one data row");
  }
  
  const headers = lines[0].split(",").map(h => h.trim());
  
  // Validate headers
  const expectedHeaders = ["Date", "GPT-4", "Gemini", "PaLM-2", "Claude", "LLaMA-3.1"];
  if (headers.length !== expectedHeaders.length) {
    throw new Error(`Expected ${expectedHeaders.length} columns, got ${headers.length}`);
  }
  
  for (let i = 0; i < expectedHeaders.length; i++) {
    if (headers[i] !== expectedHeaders[i]) {
      throw new Error(`Expected header "${expectedHeaders[i]}" at position ${i}, got "${headers[i]}"`);
    }
  }
  
  const data = [];
  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(",").map(v => v.trim());
    if (values.length !== headers.length) continue;
    
    const date = parseDate(values[0]);
    if (!date) {
      console.warn(`Skipping invalid date: ${values[0]}`);
      continue;
    }
    
    const row = { date: date, dateStr: values[0] };
    for (let j = 1; j < headers.length; j++) {
      const value = parseFloat(values[j]);
      if (isNaN(value)) {
        throw new Error(`Invalid number in row ${i + 1}, column ${headers[j]}: ${values[j]}`);
      }
      row[headers[j]] = value;
    }
    data.push(row);
  }
  
  // Sort by date
  data.sort((a, b) => a.date - b.date);
  
  return data;
}

// Create streamgraph visualization
function createStreamgraph(data) {
  // Clear previous visualization
  d3.select("#visualization").selectAll("*").remove();
  
  if (!data || data.length === 0) {
    d3.select("#visualization")
      .append("p")
      .text("No data to visualize");
    return;
  }
  
  // Set up dimensions
  const margin = { top: 20, right: 200, bottom: 60, left: 60 };
  const width = 1000;
  const height = 600;
  const chartWidth = width - margin.left - margin.right;
  const chartHeight = height - margin.top - margin.bottom;
  
  // Create SVG
  const svg = d3.select("#visualization")
    .append("svg")
    .attr("width", width)
    .attr("height", height);
  
  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);
  
  // Prepare data for stacking
  const xScale = d3.scaleTime()
    .domain(d3.extent(data, d => d.date))
    .range([0, chartWidth]);
  
  // Create stack
  const stack = d3.stack()
    .keys(modelNames)
    .value((d, key) => d[key] || 0)
    .offset(d3.stackOffsetWiggle);
  
  const stackedData = stack(data);
  
  // Y scale for the streamgraph
  const yMin = d3.min(stackedData, series => d3.min(series, d => d[0]));
  const yMax = d3.max(stackedData, series => d3.max(series, d => d[1]));
  
  const yScale = d3.scaleLinear()
    .domain([yMin, yMax])
    .range([chartHeight, 0]);
  
  // Create area generator
  const area = d3.area()
    .x(d => xScale(d.data.date))
    .y0(d => yScale(d[0]))
    .y1(d => yScale(d[1]))
    .curve(d3.curveBasis);
  
  // Draw areas
  const areas = g.selectAll(".area")
    .data(stackedData)
    .enter()
    .append("path")
    .attr("class", "area")
    .attr("fill", d => colors[d.key])
    .attr("d", area)
    .style("opacity", 0.8)
    .on("mouseover", function(event, d) {
      d3.select(this).style("opacity", 1);
      showTooltip(event, d.key, data);
    })
    .on("mousemove", function(event) {
      moveTooltip(event);
    })
    .on("mouseout", function() {
      d3.select(this).style("opacity", 0.8);
      hideTooltip();
    });
  
  // Add axes
  const xAxis = d3.axisBottom(xScale)
    .tickFormat(d3.timeFormat("%b %Y"))
    .ticks(d3.timeMonth.every(1));
  
  const yAxis = d3.axisLeft(yScale);
  
  g.append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${chartHeight})`)
    .call(xAxis)
    .selectAll("text")
    .style("text-anchor", "end")
    .attr("dx", "-.8em")
    .attr("dy", ".15em")
    .attr("transform", "rotate(-45)");
  
  g.append("g")
    .attr("class", "axis")
    .call(yAxis);
  
  // Add axis labels
  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("y", 0 - margin.left)
    .attr("x", 0 - (chartHeight / 2))
    .attr("dy", "1em")
    .style("text-anchor", "middle")
    .text("Hashtag Count");
  
  g.append("text")
    .attr("transform", `translate(${chartWidth / 2}, ${chartHeight + margin.bottom - 10})`)
    .style("text-anchor", "middle")
    .text("Date");
  
  // Create legend
  const legend = svg.append("g")
    .attr("transform", `translate(${width - margin.right + 20}, ${margin.top})`);
  
  const legendItems = legend.selectAll(".legend-item")
    .data(modelNames)
    .enter()
    .append("g")
    .attr("class", "legend-item")
    .attr("transform", (d, i) => `translate(0, ${i * 25})`);
  
  legendItems.append("rect")
    .attr("width", 18)
    .attr("height", 18)
    .attr("fill", d => colors[d]);
  
  legendItems.append("text")
    .attr("x", 24)
    .attr("y", 9)
    .attr("dy", ".35em")
    .style("font-size", "12px")
    .text(d => d);
}

// Tooltip element
let tooltip = null;

function showTooltip(event, modelName, allData) {
  // Remove existing tooltip
  if (tooltip) {
    tooltip.remove();
  }
  
  // Create tooltip
  tooltip = d3.select("body")
    .append("div")
    .attr("class", "tooltip")
    .style("opacity", 0);
  
  // Get data for this model
  const modelData = allData.map(d => ({
    date: d.date,
    dateStr: d.dateStr,
    value: d[modelName] || 0
  }));
  
  // Format date for display (convert ISO to "MMM" format)
  const formatDateForDisplay = (dateStr) => {
    // If already in "MMM YYYY" format, extract just month
    if (dateStr.match(/^[A-Za-z]{3} \d{4}$/)) {
      return dateStr.split(" ")[0];
    }
    // If ISO format, convert to month abbreviation
    const date = parseDate(dateStr);
    if (date) {
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      return monthNames[date.getMonth()];
    }
    return dateStr;
  };
  
  // Create tooltip content
  tooltip.append("div")
    .attr("class", "tooltip-title")
    .text(modelName);
  
  // Create mini bar chart
  const tooltipWidth = 300;
  const tooltipHeight = 150;
  const tooltipMargin = { top: 5, right: 5, bottom: 25, left: 30 };
  const tooltipChartWidth = tooltipWidth - tooltipMargin.left - tooltipMargin.right;
  const tooltipChartHeight = tooltipHeight - tooltipMargin.top - tooltipMargin.bottom;
  
  const tooltipSvg = tooltip.append("svg")
    .attr("class", "tooltip-chart")
    .attr("width", tooltipWidth)
    .attr("height", tooltipHeight);
  
  const tooltipG = tooltipSvg.append("g")
    .attr("transform", `translate(${tooltipMargin.left},${tooltipMargin.top})`);
  
  // Scales for mini chart - use formatted dates for x-axis
  const tooltipXScale = d3.scaleBand()
    .domain(modelData.map(d => formatDateForDisplay(d.dateStr)))
    .range([0, tooltipChartWidth])
    .padding(0.1);
  
  const tooltipYScale = d3.scaleLinear()
    .domain([0, d3.max(modelData, d => d.value)])
    .range([tooltipChartHeight, 0]);
  
  // Draw bars
  tooltipG.selectAll(".bar")
    .data(modelData)
    .enter()
    .append("rect")
    .attr("class", "bar")
    .attr("x", d => tooltipXScale(formatDateForDisplay(d.dateStr)))
    .attr("y", d => tooltipYScale(d.value))
    .attr("width", tooltipXScale.bandwidth())
    .attr("height", d => tooltipChartHeight - tooltipYScale(d.value))
    .attr("fill", colors[modelName]);
  
  // Add axes
  tooltipG.append("g")
    .attr("transform", `translate(0,${tooltipChartHeight})`)
    .call(d3.axisBottom(tooltipXScale))
    .selectAll("text")
    .style("text-anchor", "end")
    .attr("dx", "-.8em")
    .attr("dy", ".15em")
    .attr("transform", "rotate(-45)")
    .style("font-size", "10px");
  
  tooltipG.append("g")
    .call(d3.axisLeft(tooltipYScale))
    .style("font-size", "10px");
  
  // Position and show tooltip
  moveTooltip(event);
  tooltip.transition()
    .duration(200)
    .style("opacity", 1);
}

function moveTooltip(event) {
  if (!tooltip) return;
  
  tooltip
    .style("left", (event.pageX + 10) + "px")
    .style("top", (event.pageY - 10) + "px");
}

function hideTooltip() {
  if (tooltip) {
    tooltip.transition()
      .duration(200)
      .style("opacity", 0)
      .remove();
    tooltip = null;
  }
}

// File upload handling
document.addEventListener("DOMContentLoaded", function() {
  console.log("DOMContentLoaded event fired");
  const fileInput = document.getElementById("csvFile");
  const uploadBtn = document.getElementById("uploadBtn");
  const fileName = document.getElementById("fileName");
  console.log("Elements found:", { fileInput, uploadBtn, fileName });
  
  fileInput.addEventListener("change", function(e) {
    if (e.target.files.length > 0) {
      fileName.textContent = e.target.files[0].name;
    } else {
      fileName.textContent = "";
    }
  });
  
  uploadBtn.addEventListener("click", function() {
    console.log("Upload button clicked");
    const file = fileInput.files[0];
    if (!file) {
      alert("Please select a CSV file first.");
      return;
    }
    
    console.log("File selected:", file.name);
    const reader = new FileReader();
    reader.onload = function(e) {
      try {
        console.log("File loaded, parsing CSV...");
        const csvText = e.target.result;
        console.log("CSV text:", csvText.substring(0, 100));
        const data = parseCSV(csvText);
        console.log("Parsed data:", data);
        createStreamgraph(data);
        console.log("Streamgraph created");
      } catch (error) {
        alert("Error parsing CSV: " + error.message);
        console.error(error);
      }
    };
    
    reader.onerror = function() {
      alert("Error reading file.");
    };
    
    reader.readAsText(file);
  });
});

