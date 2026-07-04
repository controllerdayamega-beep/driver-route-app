(function () {

    if (window.USER_ROLE !== "driver") {
        return;
    }

    if (!navigator.geolocation) {
        console.log("Browser tidak mendukung GPS");
        return;
    }

    let lastLatitude = null;
    let lastLongitude = null;
    let lastSendTime = 0;

    function hitungJarak(lat1, lon1, lat2, lon2) {

        const R = 6371000;

        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;

        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) *
            Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);

        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

        return R * c;
    }

    navigator.geolocation.watchPosition(

        function (position) {

            const latitude = position.coords.latitude;
            const longitude = position.coords.longitude;

            const now = Date.now();

            let kirim = false;

            if (lastLatitude === null) {

                kirim = true;

            } else {

                const jarak = hitungJarak(
                    lastLatitude,
                    lastLongitude,
                    latitude,
                    longitude
                );

                if (jarak >= 10) {
                    kirim = true;
                }

                if ((now - lastSendTime) >= 30000) {
                    kirim = true;
                }

            }

            if (!kirim) {
                return;
            }

            lastLatitude = latitude;
            lastLongitude = longitude;
            lastSendTime = now;

            fetch("/update-location", {

                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({

                    latitude,

                    longitude,

                    accuracy: position.coords.accuracy,

                    speed: position.coords.speed || 0,

                    heading: position.coords.heading || 0

                })

            })
            .then(r => r.json())
            .then(console.log)
            .catch(console.error);

        },

        function (err) {

            console.log(err);

        },

        {

            enableHighAccuracy: true,

            maximumAge: 0,

            timeout: 10000

        }

    );

})();